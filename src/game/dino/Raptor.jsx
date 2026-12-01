import { memo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { CuboidCollider, CylinderCollider, RigidBody, useRapier } from "@react-three/rapier";
import { groups } from "../config/collisionGroups";
import { gameRefs } from "../store/useGameStore";
import {
  approach,
  beginGetUp,
  canWalk,
  carInfo,
  isCar,
  isDinoArea,
  isLost,
  isSettled,
  knock,
  lerpAngle,
  placeKinematic,
  randomIn,
  resetTo,
  stepForward,
  stepGetUp,
  toastEvery,
  turnToward,
} from "./dinoLogic";
import { fleeYaw, herdAlarm, stepFlee } from "./dinoFights";
import { RaptorModel } from "./dinoModels";

// Velociraptor: vive en el nido. A velocidad normal esquiva el coche de un
// salto; si lo chocas sale volando como un alien. Con el turbo pisado corre
// junto al coche en formación hasta que lo sueltas.
// Si un T-Rex ataca a uno, este pelea saltando a su alrededor y el resto de la
// manada sale corriendo (dinoFights.js).

const WANDER_SPEED = 3;
const RETURN_SPEED = 8;
const MAX_RUN_SPEED = 36;
const JOIN_RANGE = 22;
const JOIN_SPEED = 12;
const DODGE_RANGE = 10;
const DODGE_SPEED = 14;
const DODGE_TIME = 0.4;
const REACTION = 0.12;
const SLOW_TIME = 0.8;
const DIZZY_TIME = 1.4;
const RUN_HIT_SPEED = 8; // corriendo junto al coche, un roce no lo tumba
// Puesto en la formación: [derecha, delante] respecto al coche
const SLOTS = [
  [3.4, -0.4],
  [-3.4, -0.4],
  [6.6, -3.6],
  [-6.6, -3.6],
  [0, -6.8],
  [9.8, -6.8],
  [-9.8, -6.8],
  [0, -10.4],
];
// Peleas con el T-Rex
const FIGHT_ORBIT = 4.4; // radio al que salta alrededor del T-Rex
const FIGHT_SPEED = 11;
const SCATTER_SPEED = 16;
const FLEE_SPEED = 14;

const Raptor = ({ data }) => {
  const body = useRef(null);
  const bodyRef = useRef(null);
  const headRef = useRef(null);
  const tailRef = useRef(null);
  const legLRef = useRef(null);
  const legRRef = useRef(null);
  const starsRef = useRef(null);
  const st = useRef(null);
  const { rapier } = useRapier();

  const ensureState = () => {
    if (!st.current) {
      st.current = {
        mode: "idle",
        timer: 0,
        pause: Math.random() * 2,
        pos: { x: data.start[0], z: data.start[1] },
        yaw: Math.random() * Math.PI * 2,
        speed: 0,
        vel: { x: 0, z: 0 },
        target: [...data.start],
        dodge: { x: 0, z: 0 },
        phase: Math.random() * 6,
        kind: "raptor",
        fight: null, // pelea con un T-Rex (dinoFights.js)
        flee: null,
        huntedBy: null,
        scatterRex: null, // T-Rex del que huye la manada
        orbit: Math.random() * Math.PI * 2, // ángulo alrededor del T-Rex en la pelea
      };
      gameRefs.dino.all[`raptor${data.id}`] = st.current;
    }
    return st.current;
  };
  const setMode = (s, mode) => {
    s.mode = mode;
    s.timer = 0;
    if (starsRef.current) starsRef.current.visible = mode === "dizzy";
  };

  const handleHit = ({ other }) => {
    if (!isCar(other)) return;
    const rb = body.current;
    const s = ensureState();
    if (!rb) return;
    if (s.mode === "run") {
      const v = gameRefs.lastVelocity;
      if (Math.hypot(v.x - s.vel.x, v.z - s.vel.z) < RUN_HIT_SPEED) return;
    }
    if (s.mode === "knocked" && s.timer < 0.3) return;
    knock(rb, rapier, other, 1);
    setMode(s, "knocked");
  };

  // ¿El coche viene hacia él? Devuelve el lado hacia el que saltar (o 0)
  const dodgeSide = (s, car) => {
    if (car.boost || car.speed < 3 || car.flying) return 0;
    const dx = s.pos.x - car.x;
    const dz = s.pos.z - car.z;
    const d = Math.hypot(dx, dz);
    if (d > DODGE_RANGE || d < 0.01) return 0;
    const ux = car.vx / car.speed;
    const uz = car.vz / car.speed;
    const ahead = dx * ux + dz * uz; // distancia por delante del coche
    const lateral = dx * uz - dz * ux; // distancia a un lado de su trayectoria
    if (ahead < 0 || Math.abs(lateral) > 2.6) return 0;
    return lateral >= 0 ? 1 : -1;
  };

  useFrame((state, rawDelta) => {
    const rb = body.current;
    if (!rb || !isDinoArea()) return;
    const s = ensureState();
    const dt = Math.min(rawDelta, 0.1);
    const t = state.clock.elapsedTime;
    s.timer += dt;
    const car = carInfo();
    let lift = 0;

    const canJoin =
      car && car.boost && car.onLand && car.speed > JOIN_SPEED && Math.hypot(car.x - s.pos.x, car.z - s.pos.z) < JOIN_RANGE;

    // Peleas con el T-Rex: pelear, huir o salir corriendo con la manada
    const calm = s.mode === "idle" || s.mode === "return" || s.mode === "slow" || s.mode === "dodge" || s.mode === "alert";
    if (s.mode !== "knocked" && s.mode !== "gettingUp") {
      if (s.fight && s.mode !== "fight") {
        setMode(s, "fight");
      } else if (!s.fight && s.flee && s.mode !== "flee") {
        setMode(s, "flee");
      } else if (calm) {
        const alarm = herdAlarm("raptor", s);
        if (alarm) {
          s.scatterRex = alarm.rex;
          setMode(s, "scatter");
        }
      }
    }

    if (s.mode === "knocked") {
      if (isLost(rb)) {
        resetTo(rb, rapier, s, data.start);
        setMode(s, "idle");
      } else if (isSettled(rb, s.timer)) {
        beginGetUp(rb, rapier, s, data.start);
        setMode(s, "gettingUp");
      }
    } else if (s.mode === "gettingUp") {
      if (stepGetUp(rb, s, dt, 0.5)) setMode(s, "dizzy");
    } else {
      if (s.mode === "dizzy") {
        s.yaw += Math.sin(t * 6) * dt * 1.5;
        s.speed = 0;
        if (starsRef.current) starsRef.current.rotation.y = t * 4;
        if (s.timer > DIZZY_TIME) {
          s.target = randomIn(data.home, 0.7);
          setMode(s, "return");
        }
      } else if (canJoin && (s.mode === "idle" || s.mode === "return" || s.mode === "slow" || s.mode === "dodge")) {
        setMode(s, "run");
        toastEvery("raptorsJoin", 10);
      } else if (s.mode === "idle" || s.mode === "return") {
        const side = car ? dodgeSide(s, car) : 0;
        if (side) {
          // Salto lateral, perpendicular a la trayectoria del coche
          const ux = car.vx / car.speed;
          const uz = car.vz / car.speed;
          s.dodge = { x: uz * side, z: -ux * side };
          setMode(s, "alert");
        } else {
          const home = s.mode === "return";
          const dx = s.target[0] - s.pos.x;
          const dz = s.target[1] - s.pos.z;
          if (Math.hypot(dx, dz) < (home ? 1.5 : 0.5)) {
            if (home) setMode(s, "idle");
            s.speed = approach(s.speed, 0, 10 * dt);
            s.pause -= dt;
            if (s.pause <= 0) {
              s.target = randomIn(data.home, 1);
              s.pause = 0.6 + Math.random() * 2.5;
            }
          } else {
            s.yaw = turnToward(s.yaw, Math.atan2(dx, dz), 5 * dt);
            s.speed = approach(s.speed, home ? RETURN_SPEED : WANDER_SPEED, 10 * dt);
          }
          if (!stepForward(s.pos, s.yaw, s.speed, dt)) s.target = randomIn(data.home, 0.6);
          s.vel = { x: Math.sin(s.yaw) * s.speed, z: Math.cos(s.yaw) * s.speed };
        }
      } else if (s.mode === "alert") {
        s.speed = approach(s.speed, 0, 20 * dt);
        if (s.timer > REACTION) setMode(s, "dodge");
      } else if (s.mode === "dodge") {
        const k = Math.min(1, s.timer / DODGE_TIME);
        lift = Math.sin(Math.PI * k) * 0.7;
        s.vel = { x: s.dodge.x * DODGE_SPEED, z: s.dodge.z * DODGE_SPEED };
        const nx = s.pos.x + s.vel.x * dt;
        const nz = s.pos.z + s.vel.z * dt;
        if (canWalk(nx, nz)) {
          s.pos.x = nx;
          s.pos.z = nz;
        }
        s.speed = DODGE_SPEED;
        s.yaw = lerpAngle(s.yaw, Math.atan2(s.dodge.x, s.dodge.z), Math.min(1, dt * 10));
        if (k >= 1) {
          s.target = [s.pos.x, s.pos.z];
          s.pause = 0.8 + Math.random();
          setMode(s, "idle");
        }
      } else if (s.mode === "run") {
        if (!car || !car.boost || !car.onLand) {
          setMode(s, "slow");
        } else {
          // Corre en su puesto de la formación, a la velocidad del coche
          const [right, ahead] = SLOTS[data.slot % SLOTS.length];
          const fx = Math.sin(car.heading);
          const fz = Math.cos(car.heading);
          const tx = car.x - fz * right + fx * ahead;
          const tz = car.z + fx * right + fz * ahead;
          let vx = car.vx + (tx - s.pos.x) * 3;
          let vz = car.vz + (tz - s.pos.z) * 3;
          const sp = Math.hypot(vx, vz);
          if (sp > MAX_RUN_SPEED) {
            vx *= MAX_RUN_SPEED / sp;
            vz *= MAX_RUN_SPEED / sp;
          }
          const nx = s.pos.x + vx * dt;
          const nz = s.pos.z + vz * dt;
          if (!canWalk(nx, nz)) {
            setMode(s, "slow");
          } else {
            s.pos.x = nx;
            s.pos.z = nz;
            s.vel = { x: vx, z: vz };
            s.speed = Math.hypot(vx, vz);
            if (s.speed > 1) s.yaw = lerpAngle(s.yaw, Math.atan2(vx, vz), Math.min(1, dt * 10));
          }
        }
      } else if (s.mode === "fight") {
        // Salta alrededor del T-Rex dando patadas, siempre mirándolo
        const rex = s.fight.rex;
        s.orbit += dt * 1.6;
        const tx = rex.pos.x + Math.sin(s.orbit) * FIGHT_ORBIT;
        const tz = rex.pos.z + Math.cos(s.orbit) * FIGHT_ORBIT;
        const dx = tx - s.pos.x;
        const dz = tz - s.pos.z;
        const d = Math.hypot(dx, dz);
        const step = Math.min(d, FIGHT_SPEED * dt);
        if (d > 0.01 && canWalk(s.pos.x + (dx / d) * step, s.pos.z + (dz / d) * step)) {
          s.pos.x += (dx / d) * step;
          s.pos.z += (dz / d) * step;
        }
        s.speed = Math.min(FIGHT_SPEED, d * 6);
        s.yaw = lerpAngle(s.yaw, Math.atan2(rex.pos.x - s.pos.x, rex.pos.z - s.pos.z), Math.min(1, dt * 10));
        lift = Math.abs(Math.sin(s.timer * 7)) * 0.8;
      } else if (s.mode === "scatter" || s.mode === "flee") {
        // Corre lejos del T-Rex: la manada mientras dura la pelea, la víctima FLEE_TIME s
        const scatter = s.mode === "scatter";
        const rex = s.scatterRex;
        if (scatter && (!rex || !rex.fight)) {
          s.scatterRex = null;
          s.target = randomIn(data.home, 0.7);
          setMode(s, "return");
        } else {
          const away = scatter ? Math.atan2(s.pos.x - rex.pos.x, s.pos.z - rex.pos.z) : fleeYaw(s);
          s.yaw = turnToward(s.yaw, away + (s.detour || 0), 6 * dt);
          s.speed = approach(s.speed, scatter ? SCATTER_SPEED : FLEE_SPEED, 20 * dt);
          if (stepForward(s.pos, s.yaw, s.speed, dt)) {
            s.detour = (s.detour || 0) * Math.exp(-dt);
          } else {
            s.detour = (s.detour || 0) + 2 * dt; // agua delante: corre más de lado
            s.speed *= 0.5;
          }
          s.vel = { x: Math.sin(s.yaw) * s.speed, z: Math.cos(s.yaw) * s.speed };
          if (!scatter && stepFlee(s, dt)) {
            s.detour = 0;
            s.target = randomIn(data.home, 0.7);
            setMode(s, "return");
          }
        }
      } else if (s.mode === "slow") {
        // Frena y luego vuelve al nido
        const k = Math.exp(-4 * dt);
        s.vel = { x: s.vel.x * k, z: s.vel.z * k };
        const nx = s.pos.x + s.vel.x * dt;
        const nz = s.pos.z + s.vel.z * dt;
        if (canWalk(nx, nz)) {
          s.pos.x = nx;
          s.pos.z = nz;
        }
        s.speed = Math.hypot(s.vel.x, s.vel.z);
        if (s.timer > SLOW_TIME) {
          s.target = randomIn(data.home, 0.7);
          setMode(s, "return");
        }
      }
      placeKinematic(rb, s.pos, s.yaw, lift);
    }

    // Animación: zancadas más rápidas cuanto más corre
    const moving = s.mode !== "knocked" && s.mode !== "gettingUp";
    s.phase += dt * (3 + s.speed * 0.75);
    const amp = moving ? Math.min(0.9, 0.2 + s.speed * 0.035) * Math.min(1, s.speed / 1.5) : Math.sin(t * 26) * 0.7;
    const swing = Math.sin(s.phase) * amp;
    if (legLRef.current) legLRef.current.rotation.x = swing;
    if (legRRef.current) legRRef.current.rotation.x = -swing;
    if (bodyRef.current) {
      bodyRef.current.position.y = Math.abs(Math.cos(s.phase)) * 0.08 * Math.min(1, s.speed / 3);
      bodyRef.current.rotation.x = Math.min(1, s.speed / 20) * 0.25;
    }
    if (headRef.current) headRef.current.rotation.x = -Math.min(1, s.speed / 20) * 0.2 + Math.sin(s.phase * 2) * 0.05;
    if (tailRef.current) tailRef.current.rotation.y = Math.sin(t * 2 + s.phase * 0.3) * (s.speed > 10 ? 0.06 : 0.2);
  });

  return (
    <RigidBody
      ref={body}
      type="kinematicPosition"
      colliders={false}
      position={[data.start[0], 0, data.start[1]]}
      canSleep={false}
    >
      <CuboidCollider
        args={[0.32, 0.5, 0.9]}
        position={[0, 1.0, 0]}
        density={0.6}
        friction={0.8}
        restitution={0.35}
        collisionGroups={groups.alien}
      />
      <CylinderCollider
        sensor
        args={[0.8, 0.9]}
        position={[0, 1.0, 0.1]}
        collisionGroups={groups.sensor}
        onIntersectionEnter={handleHit}
      />
      <RaptorModel bodyRef={bodyRef} headRef={headRef} tailRef={tailRef} legLRef={legLRef} legRRef={legRRef} starsRef={starsRef} />
    </RigidBody>
  );
};

export default memo(Raptor);
