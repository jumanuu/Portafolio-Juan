import { useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { nearestTrailIndex, TRAIL } from "../config/dinoIsland";
import { gameRefs } from "../store/useGameStore";
import { angleDelta, approach, biteCar, carInfo, groundAt, isDinoArea, stepForward, toastEvery, turnToward } from "./dinoLogic";
import { TREX_MOUTH, TRexModel } from "./dinoModels";

// T-Rex: patrulla el sendero que rodea el volcán. Si ve el coche cerca ruge y lo
// persigue 3 s (más rápido que el coche sin turbo); si lo muerde, del coche
// saltan chispas y sale volando lejos del T-Rex. Después vuelve a su camino.

const WALK_SPEED = 5;
const RETURN_SPEED = 7;
const CHASE_SPEED = 23; // velocidad máxima normal del coche: 20; con turbo: 30
const CHASE_ACCEL = 16;
const CHASE_TURN = 3; // rad/s: un giro cerrado lo esquiva
const SIGHT = 28;
const LOOK_RANGE = 45; // sigue al coche con la cabeza
const CHASE_TIME = 3;
const ROAR_TIME = 0.8;
const BITE_TIME = 1.1;
const COOLDOWN = 5;
const BITE_RANGE = 3.2;
const BITE_POWER = 34; // fuerza del lanzamiento del coche
const STEP_SHAKE_RANGE = 40;

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

const TRex = () => {
  const root = useRef(null);
  const bodyRef = useRef(null);
  const headRef = useRef(null);
  const jawRef = useRef(null);
  const tail1Ref = useRef(null);
  const tail2Ref = useRef(null);
  const legLRef = useRef(null);
  const legRRef = useRef(null);
  const kneeLRef = useRef(null);
  const kneeRRef = useRef(null);
  const footLRef = useRef(null);
  const footRRef = useRef(null);
  const armLRef = useRef(null);
  const armRRef = useRef(null);
  const st = useRef(null);
  const ensureState = () => {
    if (!st.current) {
      const [x, z] = TRAIL[0];
      const [nx, nz] = TRAIL[1];
      st.current = {
        mode: "patrol",
        pos: { x, z },
        yaw: Math.atan2(nx - x, nz - z),
        speed: 0,
        idx: 1,
        timer: 0,
        cooldown: 0,
        phase: 0,
        step: 0,
        jaw: 0,
        look: 0,
        turn: 0,
        lean: 0,
        flick: 1,
      };
      gameRefs.dino.trex = { x, z, chasing: false };
      gameRefs.dino.all.trex = st.current;
    }
    return st.current;
  };

  const setMode = (s, mode) => {
    s.mode = mode;
    s.timer = 0;
  };

  // Pose de una pata: cadera, rodilla (se dobla al levantar el pie) y tobillo (el pie queda plano)
  const poseLeg = (hip, knee, foot, phase, amp, lift) => {
    const h = Math.sin(phase) * amp;
    const k = Math.max(0, -Math.cos(phase)) * lift;
    if (hip) hip.rotation.x = h - k * 0.35;
    if (knee) knee.rotation.x = k;
    if (foot) foot.rotation.x = -(h - k * 0.35) - k;
  };

  useFrame((state, rawDelta) => {
    const g = root.current;
    if (!g || !isDinoArea()) return;
    const s = ensureState();
    const dt = Math.min(rawDelta, 0.1);
    const t = state.clock.elapsedTime;
    const car = carInfo();
    s.timer += dt;
    s.cooldown = Math.max(0, s.cooldown - dt);
    const dCar = car ? Math.hypot(car.x - s.pos.x, car.z - s.pos.z) : Infinity;
    const prevYaw = s.yaw;
    let headUp = 0;
    let headTurn = null; // giro de cabeza forzado (mordisco)
    let headShake = 0;
    let jawOpen = 0.05;
    let rear = 0; // se echa hacia atrás al rugir
    let arms = Math.sin(t * 2.2) * 0.12;

    if (s.mode === "patrol" || s.mode === "return") {
      const [tx, tz] = TRAIL[s.idx];
      const d = Math.hypot(tx - s.pos.x, tz - s.pos.z);
      if (d < (s.mode === "patrol" ? 2.5 : 3.5)) {
        s.idx = (s.idx + 1) % TRAIL.length;
        if (s.mode === "return") setMode(s, "patrol");
      }
      s.yaw = turnToward(s.yaw, Math.atan2(tx - s.pos.x, tz - s.pos.z), 1.8 * dt);
      s.speed = approach(s.speed, s.mode === "patrol" ? WALK_SPEED : RETURN_SPEED, 6 * dt);
      if (!stepForward(s.pos, s.yaw, s.speed, dt)) s.speed = 0;
      // Lo ve: el coche en tierra, cerca y sin estar volando
      if (car && car.onLand && !car.flying && s.cooldown === 0 && dCar < SIGHT) {
        setMode(s, "roar");
        gameRefs.shake = Math.max(gameRefs.shake, 0.5);
        toastEvery("trexChase", 4);
      }
    } else if (s.mode === "roar") {
      s.speed = approach(s.speed, 0, 14 * dt);
      stepForward(s.pos, s.yaw, s.speed, dt);
      if (car) s.yaw = turnToward(s.yaw, Math.atan2(car.x - s.pos.x, car.z - s.pos.z), 4 * dt);
      const k = Math.sin(Math.min(1, s.timer / ROAR_TIME) * Math.PI);
      headUp = k * 0.75;
      rear = k * 0.16;
      headShake = Math.sin(t * 34) * 0.07 * k;
      jawOpen = 0.95;
      arms = Math.sin(t * 22) * 0.5;
      if (s.timer > 0.15 && s.timer < 0.6) gameRefs.shake = Math.max(gameRefs.shake, 0.35 * k * Math.max(0, 1 - dCar / 60));
      if (s.timer > ROAR_TIME) setMode(s, "chase");
    } else if (s.mode === "chase") {
      if (car) {
        // Apunta un poco por delante del coche
        const aimX = car.x + car.vx * 0.25;
        const aimZ = car.z + car.vz * 0.25;
        s.yaw = turnToward(s.yaw, Math.atan2(aimX - s.pos.x, aimZ - s.pos.z), CHASE_TURN * dt);
      }
      s.speed = approach(s.speed, CHASE_SPEED, CHASE_ACCEL * dt);
      if (!stepForward(s.pos, s.yaw, s.speed, dt)) s.speed *= 0.5;
      jawOpen = 0.45 + Math.sin(t * 9) * 0.12;
      arms = Math.sin(s.phase * 2) * 0.45;
      const mouthX = s.pos.x + Math.sin(s.yaw) * TREX_MOUTH;
      const mouthZ = s.pos.z + Math.cos(s.yaw) * TREX_MOUTH;
      if (car && !car.flying && Math.hypot(car.x - mouthX, car.z - mouthZ) < BITE_RANGE) {
        // Sacude la cabeza hacia el lado del coche y lo lanza hacia allí
        const side = (car.x - s.pos.x) * Math.cos(s.yaw) - (car.z - s.pos.z) * Math.sin(s.yaw);
        s.flick = side >= 0 ? 1 : -1; // +1: el coche está a su izquierda (más yaw)
        const throwYaw = s.yaw + s.flick * 0.45;
        biteCar(Math.sin(throwYaw), Math.cos(throwYaw), BITE_POWER);
        setMode(s, "bite");
      } else if (s.timer > CHASE_TIME || !car) {
        s.cooldown = COOLDOWN;
        s.idx = nearestTrailIndex(s.pos.x, s.pos.z);
        setMode(s, "return");
      }
    } else if (s.mode === "bite") {
      s.speed = approach(s.speed, 0, 18 * dt);
      stepForward(s.pos, s.yaw, s.speed, dt);
      // Mordisco: cierra de golpe, sacude la cabeza de lado (lanza el coche) y ruge satisfecho
      const k = s.timer;
      jawOpen = k < 0.08 ? 0.9 : k < 0.45 ? 0 : Math.min(0.7, (k - 0.45) * 3);
      headTurn = Math.sin(Math.min(1, k / 0.4) * Math.PI) * 0.9 * s.flick;
      headUp = k < 0.45 ? 0.15 : Math.sin(Math.min(1, (k - 0.45) / 0.6) * Math.PI) * 0.55;
      headShake = k > 0.45 ? Math.sin(t * 30) * 0.05 : 0;
      arms = Math.sin(t * 18) * 0.4;
      if (s.timer > BITE_TIME) {
        s.cooldown = COOLDOWN;
        s.idx = nearestTrailIndex(s.pos.x, s.pos.z);
        setMode(s, "return");
      }
    }

    // --- Pose y animación
    const y = groundAt(s.pos.x, s.pos.z);
    g.position.set(s.pos.x, y, s.pos.z);
    g.rotation.y = s.yaw;
    // Velocidad de giro (para que la cola compense las curvas)
    const turnRate = angleDelta(prevYaw, s.yaw) / Math.max(dt, 1e-3);
    s.turn += (turnRate - s.turn) * Math.min(1, dt * 6);
    const run = Math.min(1, s.speed / CHASE_SPEED);
    const stride = Math.min(1, s.speed / WALK_SPEED);
    s.phase += dt * (2.2 + s.speed * 0.42);

    // Patas: zancada más larga y rodillas más altas al correr
    const amp = (0.28 + 0.32 * run) * stride;
    const lift = (0.5 + 0.6 * run) * stride;
    poseLeg(legLRef.current, kneeLRef.current, footLRef.current, s.phase, amp, lift);
    poseLeg(legRRef.current, kneeRRef.current, footRRef.current, s.phase + Math.PI, amp, lift);

    // Pisadas: la tierra tiembla si el coche está cerca
    const step = Math.floor(s.phase / Math.PI + 0.5);
    if (step !== s.step) {
      s.step = step;
      if (stride > 0.5 && dCar < STEP_SHAKE_RANGE) {
        gameRefs.shake = Math.max(gameRefs.shake, (0.1 + run * 0.2) * (1 - dCar / STEP_SHAKE_RANGE));
      }
    }

    if (bodyRef.current) {
      const b = bodyRef.current;
      // Rebote al pisar, balanceo de lado a lado y respiración
      const breathe = Math.sin(t * 1.7) * 0.04 * (1 - stride);
      b.position.y = Math.abs(Math.cos(s.phase)) * (0.12 + 0.12 * run) * stride - 0.06 * stride + breathe;
      s.lean += (run * 0.16 - rear - s.lean) * Math.min(1, dt * 5);
      b.rotation.x = s.lean;
      b.rotation.z = Math.sin(s.phase) * 0.045 * stride - clamp(s.turn, -2, 2) * 0.03;
      b.rotation.y = Math.sin(s.phase) * 0.03 * stride;
    }

    // Cabeza: contrarresta el rebote y sigue al coche con la mirada
    if (headRef.current) {
      const h = headRef.current;
      let look = 0;
      if (car && dCar < LOOK_RANGE && s.mode !== "bite") {
        look = clamp(angleDelta(s.yaw, Math.atan2(car.x - s.pos.x, car.z - s.pos.z)), -0.6, 0.6);
      }
      s.look += ((headTurn ?? look) - s.look) * Math.min(1, dt * (headTurn !== null ? 16 : 4));
      h.rotation.y = s.look;
      h.rotation.x = -headUp - Math.cos(s.phase * 2) * 0.05 * stride + s.lean * 0.4;
      h.rotation.z = headShake;
    }
    s.jaw += (jawOpen - s.jaw) * Math.min(1, dt * 20);
    if (jawRef.current) jawRef.current.rotation.x = s.jaw;

    // Brazos
    if (armLRef.current) armLRef.current.rotation.x = arms;
    if (armRRef.current) armRRef.current.rotation.x = -arms * 0.8 + Math.sin(t * 2.6) * 0.06;

    // Cola: se mece con el paso, compensa las curvas y se estira al correr
    const sway = Math.sin(s.phase + Math.PI / 2) * (0.1 + 0.06 * stride);
    const counter = -clamp(s.turn, -2.5, 2.5) * 0.16;
    if (tail1Ref.current) {
      tail1Ref.current.rotation.y = sway * (1 - run * 0.5) + counter + Math.sin(t * 1.1) * 0.05 * (1 - stride);
      tail1Ref.current.rotation.x = 0.08 - run * 0.1 + rear * 0.6;
    }
    if (tail2Ref.current) {
      tail2Ref.current.rotation.y = Math.sin(s.phase + Math.PI / 2 - 0.9) * (0.16 + 0.08 * stride) * (1 - run * 0.5) + counter * 1.2;
      tail2Ref.current.rotation.x = -run * 0.06;
    }

    const marker = gameRefs.dino.trex;
    marker.x = s.pos.x;
    marker.z = s.pos.z;
    marker.chasing = s.mode === "roar" || s.mode === "chase";
  });

  return (
    <group ref={root} position={[TRAIL[0][0], 0, TRAIL[0][1]]}>
      <TRexModel
        bodyRef={bodyRef}
        headRef={headRef}
        jawRef={jawRef}
        tail1Ref={tail1Ref}
        tail2Ref={tail2Ref}
        legLRef={legLRef}
        legRRef={legRRef}
        kneeLRef={kneeLRef}
        kneeRRef={kneeRRef}
        footLRef={footLRef}
        footRRef={footRRef}
        armLRef={armLRef}
        armRRef={armRRef}
      />
    </group>
  );
};

export default TRex;
