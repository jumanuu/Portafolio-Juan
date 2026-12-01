import { memo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { CuboidCollider, CylinderCollider, RigidBody, useRapier } from "@react-three/rapier";
import { groups } from "../config/collisionGroups";
import { gameRefs, throwCar } from "../store/useGameStore";
import {
  approach,
  beginGetUp,
  carInfo,
  isCar,
  isDinoArea,
  isLost,
  isSettled,
  knock,
  placeKinematic,
  randomIn,
  resetTo,
  stepForward,
  stepGetUp,
  toastEvery,
  turnToward,
} from "./dinoLogic";
import { fleeYaw, herdAlarm, stepFlee, throwRex } from "./dinoFights";
import { TrikeModel } from "./dinoModels";

// Triceratops: pasta en el prado. Si el coche lo choca sale volando como un
// alien; al levantarse escarba, carga contra el coche y lo lanza por los aires.
// Si un T-Rex ataca a uno de la manada, este se defiende con los cuernos y los
// demás embisten al T-Rex hasta mandarlo a volar (dinoFights.js).

const WALK_SPEED = 2.2;
const CHARGE_SPEED = 24;
const CHARGE_ACCEL = 30;
const CHARGE_TURN = 1.6;
const CHARGE_TIME = 3.5;
const ANGRY_TIME = 0.9;
const ANGRY_RANGE = 45; // al levantarse, carga si el coche está a menos de esto
const HORN_REACH = 3.1; // de su centro a la punta de los cuernos
const HIT_RANGE = 2.8;
const LAUNCH_POWER = 30;
// Peleas con el T-Rex
const RALLY_ANGRY = 0.6; // escarba antes de embestir al T-Rex
const RALLY_TIMEOUT = 6;
const REX_HIT_RANGE = 3.4; // de la punta de los cuernos al T-Rex
const FLEE_SPEED = 8;

const Triceratops = ({ data }) => {
  const body = useRef(null);
  const headRef = useRef(null);
  const legFLRef = useRef(null);
  const legFRRef = useRef(null);
  const legBLRef = useRef(null);
  const legBRRef = useRef(null);
  const starsRef = useRef(null);
  const st = useRef(null);
  const { rapier } = useRapier();

  const ensureState = () => {
    if (!st.current) {
      st.current = {
        mode: "graze",
        timer: 0,
        pause: Math.random() * 3,
        pos: { x: data.start[0], z: data.start[1] },
        yaw: Math.random() * Math.PI * 2,
        speed: 0,
        target: [...data.start],
        phase: Math.random() * 6,
        kind: "trike",
        fight: null, // pelea con un T-Rex (dinoFights.js)
        flee: null,
        huntedBy: null,
        rallyRex: null, // T-Rex al que embiste para defender a la manada
      };
      gameRefs.dino.all[`trike${data.id}`] = st.current;
    }
    return st.current;
  };
  const setMode = (s, mode) => {
    s.mode = mode;
    s.timer = 0;
  };

  // Lanza el coche en la dirección de la carga (y un poco hacia fuera del triceratops)
  const launch = (s, car) => {
    let nx = Math.sin(s.yaw);
    let nz = Math.cos(s.yaw);
    if (car) {
      const dx = car.x - s.pos.x;
      const dz = car.z - s.pos.z;
      const d = Math.hypot(dx, dz) || 1;
      nx = nx * 0.6 + (dx / d) * 0.4;
      nz = nz * 0.6 + (dz / d) * 0.4;
      const len = Math.hypot(nx, nz) || 1;
      nx /= len;
      nz /= len;
    }
    if (throwCar(nx, nz, LAUNCH_POWER)) toastEvery("trikeHit", 3);
    s.target = randomIn(data.home, 0.6);
    setMode(s, "recover");
  };

  const handleHit = ({ other }) => {
    if (!isCar(other)) return;
    const rb = body.current;
    const s = ensureState();
    if (!rb) return;
    // Furioso: el que sale volando es el coche
    if (s.mode === "angry" || s.mode === "charge") {
      launch(s, carInfo());
      return;
    }
    if (s.mode === "knocked" && s.timer < 0.3) return;
    knock(rb, rapier, other, 1.6);
    setMode(s, "knocked");
  };

  useFrame((state, rawDelta) => {
    const rb = body.current;
    if (!rb || !isDinoArea()) return;
    const s = ensureState();
    const dt = Math.min(rawDelta, 0.1);
    s.timer += dt;
    const car = carInfo();
    let headDown = 0;
    let paw = 0;

    // Peleas con el T-Rex: defenderse, huir o defender a la manada
    if (s.mode !== "knocked" && s.mode !== "gettingUp") {
      if (s.fight && s.mode !== "fight") {
        setMode(s, "fight");
      } else if (!s.fight && s.flee && s.mode !== "flee") {
        setMode(s, "flee");
      } else if (s.mode === "graze" || s.mode === "recover") {
        const alarm = herdAlarm("trike", s);
        if (alarm) {
          s.rallyRex = alarm.rex;
          setMode(s, "rally");
        }
      }
    }

    if (s.mode === "knocked") {
      if (isLost(rb)) {
        resetTo(rb, rapier, s, data.start);
        setMode(s, "graze");
      } else if (isSettled(rb, s.timer)) {
        beginGetUp(rb, rapier, s, data.start);
        setMode(s, "gettingUp");
      }
    } else if (s.mode === "gettingUp") {
      if (stepGetUp(rb, s, dt, 0.8)) {
        const near = car && car.onLand && Math.hypot(car.x - s.pos.x, car.z - s.pos.z) < ANGRY_RANGE;
        if (near) {
          setMode(s, "angry");
          toastEvery("trikeAngry", 6);
        } else {
          s.target = randomIn(data.home, 0.6);
          setMode(s, "recover");
        }
      }
    } else {
      if (s.mode === "graze") {
        const dx = s.target[0] - s.pos.x;
        const dz = s.target[1] - s.pos.z;
        if (Math.hypot(dx, dz) < 0.6) {
          s.speed = approach(s.speed, 0, 4 * dt);
          headDown = 0.5; // pasta
          s.pause -= dt;
          if (s.pause <= 0) {
            s.target = randomIn(data.home, 0.9);
            s.pause = 2 + Math.random() * 4;
          }
        } else {
          s.yaw = turnToward(s.yaw, Math.atan2(dx, dz), 1.5 * dt);
          s.speed = approach(s.speed, WALK_SPEED, 3 * dt);
        }
        if (!stepForward(s.pos, s.yaw, s.speed, dt)) s.target = randomIn(data.home, 0.6);
      } else if (s.mode === "angry") {
        // Escarba mirando al coche
        if (car) s.yaw = turnToward(s.yaw, Math.atan2(car.x - s.pos.x, car.z - s.pos.z), 5 * dt);
        headDown = 0.35;
        paw = Math.sin(s.timer * 16) * 0.6;
        s.speed = 0;
        if (s.timer > ANGRY_TIME) setMode(s, "charge");
      } else if (s.mode === "charge") {
        if (car) s.yaw = turnToward(s.yaw, Math.atan2(car.x - s.pos.x, car.z - s.pos.z), CHARGE_TURN * dt);
        s.speed = approach(s.speed, CHARGE_SPEED, CHARGE_ACCEL * dt);
        headDown = 0.4;
        const blocked = !stepForward(s.pos, s.yaw, s.speed, dt);
        const hornX = s.pos.x + Math.sin(s.yaw) * HORN_REACH;
        const hornZ = s.pos.z + Math.cos(s.yaw) * HORN_REACH;
        if (car && !car.flying && Math.hypot(car.x - hornX, car.z - hornZ) < HIT_RANGE) {
          launch(s, car);
        } else if (blocked || s.timer > CHARGE_TIME || !car) {
          s.target = randomIn(data.home, 0.6);
          setMode(s, "recover");
        }
      } else if (s.mode === "fight") {
        // Lo ataca un T-Rex: lo encara con los cuernos, escarba y empuja
        const rex = s.fight.rex;
        s.yaw = turnToward(s.yaw, Math.atan2(rex.pos.x - s.pos.x, rex.pos.z - s.pos.z), 5 * dt);
        s.speed = approach(s.speed, 0, 10 * dt);
        headDown = 0.45 + Math.sin(s.timer * 7) * 0.15;
        paw = Math.sin(s.timer * 14) * 0.5;
      } else if (s.mode === "rally") {
        // Defiende a la manada: escarba y embiste al T-Rex
        const rex = s.rallyRex;
        if (!rex || rex.thrown || !rex.fight || s.timer > RALLY_TIMEOUT) {
          s.rallyRex = null;
          s.target = randomIn(data.home, 0.6);
          setMode(s, "recover");
        } else {
          const toRex = Math.atan2(rex.pos.x - s.pos.x, rex.pos.z - s.pos.z);
          if (s.timer < RALLY_ANGRY) {
            s.yaw = turnToward(s.yaw, toRex, 5 * dt);
            headDown = 0.35;
            paw = Math.sin(s.timer * 16) * 0.6;
            s.speed = 0;
          } else {
            s.yaw = turnToward(s.yaw, toRex, CHARGE_TURN * 1.5 * dt);
            s.speed = approach(s.speed, CHARGE_SPEED, CHARGE_ACCEL * dt);
            headDown = 0.4;
            const blocked = !stepForward(s.pos, s.yaw, s.speed, dt);
            const hornX = s.pos.x + Math.sin(s.yaw) * HORN_REACH;
            const hornZ = s.pos.z + Math.cos(s.yaw) * HORN_REACH;
            if (Math.hypot(rex.pos.x - hornX, rex.pos.z - hornZ) < REX_HIT_RANGE) {
              throwRex(rex, Math.sin(s.yaw), Math.cos(s.yaw));
              s.rallyRex = null;
              s.target = randomIn(data.home, 0.6);
              setMode(s, "recover");
            } else if (blocked) {
              s.rallyRex = null;
              s.target = randomIn(data.home, 0.6);
              setMode(s, "recover");
            }
          }
        }
      } else if (s.mode === "flee") {
        // Tras la pelea huye del T-Rex y luego vuelve al prado
        s.yaw = turnToward(s.yaw, fleeYaw(s), 3 * dt);
        s.speed = approach(s.speed, FLEE_SPEED, 10 * dt);
        if (!stepForward(s.pos, s.yaw, s.speed, dt)) {
          const a = s.yaw + 0.9;
          s.flee.from = [s.pos.x - Math.sin(a), s.pos.z - Math.cos(a)];
          s.speed *= 0.5;
        }
        if (stepFlee(s, dt)) {
          s.target = randomIn(data.home, 0.6);
          setMode(s, "recover");
        }
      } else if (s.mode === "recover") {
        // Vuelve al prado, cansado al principio
        const dx = s.target[0] - s.pos.x;
        const dz = s.target[1] - s.pos.z;
        const tired = s.timer < 1;
        s.speed = approach(s.speed, tired ? 0 : 4, (tired ? 18 : 4) * dt);
        if (!tired) s.yaw = turnToward(s.yaw, Math.atan2(dx, dz), 2 * dt);
        stepForward(s.pos, s.yaw, s.speed, dt);
        if (Math.hypot(dx, dz) < 1.5 || s.timer > 25) setMode(s, "graze");
      }
      placeKinematic(rb, s.pos, s.yaw);
    }

    // Animación de las patas y la cabeza
    const moving = s.mode !== "knocked" && s.mode !== "gettingUp";
    s.phase += dt * (1.5 + s.speed * 0.9);
    const swing = moving ? Math.sin(s.phase) * Math.min(0.55, 0.12 + s.speed * 0.04) * Math.min(1, s.speed / 1.5) : 0;
    if (legFLRef.current) legFLRef.current.rotation.x = swing + paw;
    if (legBRRef.current) legBRRef.current.rotation.x = swing;
    if (legFRRef.current) legFRRef.current.rotation.x = -swing - paw;
    if (legBLRef.current) legBLRef.current.rotation.x = -swing;
    if (headRef.current) {
      const h = headRef.current;
      h.rotation.x += (headDown - h.rotation.x) * Math.min(1, dt * 6);
      h.rotation.y = s.mode === "angry" ? Math.sin(s.timer * 20) * 0.08 : 0;
    }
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
        args={[0.95, 0.85, 2.0]}
        position={[0, 1.6, 0.1]}
        density={0.6}
        friction={0.8}
        restitution={0.25}
        collisionGroups={groups.alien}
      />
      <CylinderCollider
        sensor
        args={[1.2, 2.0]}
        position={[0, 1.4, 0.4]}
        collisionGroups={groups.sensor}
        onIntersectionEnter={handleHit}
      />
      <TrikeModel headRef={headRef} legFLRef={legFLRef} legFRRef={legFRRef} legBLRef={legBLRef} legBRRef={legBRRef} starsRef={starsRef} />
    </RigidBody>
  );
};

export default memo(Triceratops);
