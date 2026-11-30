import { useEffect, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { CoefficientCombineRule, RigidBody, RoundCuboidCollider, useBeforePhysicsStep } from "@react-three/rapier";
import CarModel from "./CarModel";
import Bubbles from "./Bubbles";
import Sparks from "./Sparks";
import Splash from "./Splash";
import { useCarControls } from "./useCarControls";
import { CAR_SPAWN, nearestRoadPoint } from "../config/cityLayout";
import { rideHeight } from "./rideHeight";
import {
  BEACH_WIDTH,
  ISLAND_CENTER,
  MICRO_BEACH,
  MICRO_CENTER,
  microShoreDistance,
  shoreDistance,
  WATER_LEVEL,
} from "../config/islandShape";
import { DINO_CENTER, DINO_SEA_LIMIT, DINO_SPAWN, dinoShoreDistance, inDinoWorld } from "../config/dinoIsland";
import { groups } from "../config/collisionGroups";
import { detectImpact, gameRefs, placeCar, recordCarVelocity, useGameStore } from "../store/useGameStore";

const MAX_SPEED = 20;
const BOOST_SPEED = 30;
const REVERSE_SPEED = 9;
const ACCEL = 24;
const BOOST_ACCEL = 40;
const DRAG = 13;
const ZONE_DRAG = 32; // dentro de una plaza el coche se detiene antes al soltar el acelerador
const BRAKE = 45;
const GRIP = 9;
const STEER_RATE = 2.7;
// El coche flota: su altura la fija el código (sin gravedad) y su collider va
// separado del suelo (y no choca con él), así nunca roza las aristas del suelo.
const CLEARANCE = 0.3;
const HOVER_SPRING = 10;
const HOVER_MAX_VY = 7;
// Modo submarino: en el agua baja siguiendo el fondo hasta SUB_DEPTH (islandShape)
// y sigue manejándose, más lento y con menos agarre
const WATER_SPEED = 0.62;
const WATER_GRIP = 4;
const SUBMERGED_TOP = 0.95; // altura del techo del coche sobre su origen
// Mar abierto: más allá de esta distancia de la orilla (de la isla o de la micro
// isla) no se puede alejar más
const SEA_LIMIT = BEACH_WIDTH * 2.4 + 14;
const MICRO_SEA_LIMIT = MICRO_BEACH + 16;
// Choque fuerte contra un árbol (gameRefs.crash): vuelo balístico hacia atrás
// sin control y una voltereta del modelo alrededor de su centro
const CRASH_GRAVITY = 24;
const FLIP_PIVOT = 0.5; // altura del centro de la voltereta sobre el origen del modelo
// El kraken atrapa el coche (gameRefs.kraken): lo sacude, lo lleva al centro de
// la fosa hundiéndolo hasta GRAB_DEPTH y luego reaparece en la playa
const GRAB_HOLD = 0.6;
const GRAB_SINK = 2.6;
const GRAB_DEPTH = -30;

// Anula la parte de la velocidad que aleja de (cx, cz)
const stopLeaving = (next, pos, cx, cz) => {
  let ox = pos.x - cx;
  let oz = pos.z - cz;
  const len = Math.hypot(ox, oz) || 1;
  ox /= len;
  oz /= len;
  const away = next.x * ox + next.z * oz;
  if (away > 0) {
    next.x -= ox * away;
    next.z -= oz * away;
  }
};

// Punto de reaparición: en la isla de los dinosaurios, delante del portal; en la
// isla, la carretera más cercana
const respawn = (pos, yaw) => {
  if (useGameStore.getState().area === "dino") {
    placeCar(DINO_SPAWN.x, DINO_SPAWN.z, DINO_SPAWN.yaw, rideHeight(DINO_SPAWN.x, DINO_SPAWN.z));
    return;
  }
  const [x, z] = nearestRoadPoint(pos.x, pos.z);
  placeCar(x, z, yaw);
};

const approach = (value, target, step) =>
  value < target ? Math.min(value + step, target) : Math.max(value - step, target);

const Car = () => {
  const body = useRef(null);
  const model = useRef(null);
  const glow = useRef(null);
  const resetHeld = useRef(false);
  const wasInWater = useRef(false);
  // Último estado de manejo, para animar el modelo en useFrame
  const drive = useRef({ steer: 0, throttle: 0, boost: false, forward: 0 });
  const readControls = useCarControls();

  useEffect(() => {
    gameRefs.car = body.current;
    return () => {
      gameRefs.car = null;
    };
  }, []);

  // El manejo corre en cada paso de física (60 Hz fijos), no en cada frame:
  // así responde igual aunque el FPS sea bajo.
  useBeforePhysicsStep((world) => {
    const rb = body.current;
    if (!rb) return;
    gameRefs.car = rb;
    const dt = world.timestep;

    const q = rb.rotation();
    const yaw = 2 * Math.atan2(q.y, q.w);
    const fx = Math.sin(yaw);
    const fz = Math.cos(yaw);
    // Vector derecho del coche: (-cos, 0, sin)
    const rx = -fz;
    const rz = fx;

    const input = readControls(yaw);
    const pos = rb.translation();

    const grab = gameRefs.kraken;
    if (grab) {
      grab.t += dt;
      let tx = grab.sx;
      let ty = grab.sy;
      let tz = grab.sz;
      if (grab.t < GRAB_HOLD) {
        // Lo sacude en el sitio
        tx += Math.sin(grab.t * 40) * 0.25;
        ty += Math.sin((grab.t / GRAB_HOLD) * Math.PI) * 0.8;
        tz += Math.cos(grab.t * 36) * 0.25;
      } else {
        const k = Math.min(1, (grab.t - GRAB_HOLD) / GRAB_SINK);
        const e = k * k * (3 - 2 * k);
        tx += (grab.cx - grab.sx) * e;
        tz += (grab.cz - grab.sz) * e;
        ty += (GRAB_DEPTH - grab.sy) * Math.pow(k, 1.4);
      }
      rb.setTranslation({ x: tx, y: ty, z: tz }, true);
      rb.setLinvel({ x: 0, y: 0, z: 0 }, true);
      rb.setAngvel({ x: 0, y: grab.t < GRAB_HOLD ? 0 : 3, z: 0 }, true);
      gameRefs.water.inWater = true;
      gameRefs.water.submerged = true;
      gameRefs.lastVelocity = { x: 0, y: 0, z: 0 };
      gameRefs.heading = yaw;
      gameRefs.boost = false;
      drive.current = { steer: 0, throttle: 0, boost: false, forward: 0 };
      if (grab.t > GRAB_HOLD + GRAB_SINK + 0.3) respawn(pos, yaw);
      return;
    }

    if (pos.y < -10) {
      if (useGameStore.getState().area === "dino") respawn(pos, yaw);
      else placeCar(CAR_SPAWN.x, CAR_SPAWN.z, CAR_SPAWN.yaw);
      return;
    }
    const ride = rideHeight(pos.x, pos.z);
    const inWater = ride < WATER_LEVEL;
    if (inWater !== wasInWater.current) {
      // Salpicadura al entrar o salir del agua
      wasInWater.current = inWater;
      gameRefs.splash = { x: pos.x, z: pos.z, id: performance.now() };
      gameRefs.shake = Math.max(gameRefs.shake, inWater ? 0.35 : 0.15);
    }
    gameRefs.water.inWater = inWater;
    gameRefs.water.submerged = pos.y + SUBMERGED_TOP < WATER_LEVEL;
    if (input.reset && !resetHeld.current) {
      respawn(pos, yaw);
      resetHeld.current = true;
      return;
    }
    resetHeld.current = input.reset;

    const v = rb.linvel();
    detectImpact(v);

    const crash = gameRefs.crash;
    if (crash) {
      if (crash.t === 0) {
        // Voltereta hacia atrás si sale despedido de cola, hacia delante si iba en reversa
        crash.flip = crash.vx * fx + crash.vz * fz < 0 ? -1 : 1;
        crash.duration = (2 * crash.vy) / CRASH_GRAVITY;
      }
      crash.t += dt;
      crash.vy -= CRASH_GRAVITY * dt;
      const damp = Math.exp(-0.5 * dt);
      crash.vx *= damp;
      crash.vz *= damp;
      if (crash.t > 0.15 && crash.vy < 0 && pos.y <= ride) {
        // Aterriza: sigue deslizando un poco y recupera el control
        gameRefs.crash = null;
        gameRefs.shake = Math.max(gameRefs.shake, 0.45);
        v.x = crash.vx * 0.35;
        v.z = crash.vz * 0.35;
      } else {
        const flying = { x: crash.vx, y: crash.vy, z: crash.vz };
        rb.setLinvel(flying, true);
        rb.setAngvel({ x: 0, y: crash.spin, z: 0 }, true);
        gameRefs.lastVelocity = flying;
        recordCarVelocity(flying);
        gameRefs.heading = yaw;
        gameRefs.boost = false;
        drive.current = { steer: 0, throttle: 0, boost: false, forward: 0 };
        return;
      }
    }
    const spin = gameRefs.spin;
    if (spin) {
      // Trompo tras el coletazo del anquilosaurio: desliza y gira sin control
      spin.t += dt;
      const damp = Math.exp(-2.4 * dt);
      spin.vx *= damp;
      spin.vz *= damp;
      const left = Math.max(0, 1 - spin.t / spin.duration);
      const vy = Math.max(-HOVER_MAX_VY, Math.min(HOVER_MAX_VY, (ride - pos.y) * HOVER_SPRING));
      const sliding = { x: spin.vx, y: vy, z: spin.vz };
      rb.setLinvel(sliding, true);
      rb.setAngvel({ x: 0, y: spin.rate * (0.25 + 0.75 * left), z: 0 }, true);
      gameRefs.lastVelocity = sliding;
      recordCarVelocity(sliding);
      gameRefs.heading = yaw;
      gameRefs.boost = false;
      drive.current = { steer: 0, throttle: 0, boost: false, forward: 0 };
      if (spin.t >= spin.duration) gameRefs.spin = null;
      return;
    }
    let forward = v.x * fx + v.z * fz;
    let lateral = v.x * rx + v.z * rz;
    const waterK = inWater ? WATER_SPEED : 1;
    const maxSpeed = (input.boost ? BOOST_SPEED : MAX_SPEED) * waterK;
    const accel = (input.boost ? BOOST_ACCEL : ACCEL) * waterK;

    if (input.brake) {
      forward = approach(forward, 0, BRAKE * dt);
    } else if (input.throttle > 0) {
      const top = maxSpeed * input.throttle;
      forward =
        forward < top
          ? Math.min(forward + accel * input.throttle * dt * (forward < 0 ? 2 : 1), top)
          : approach(forward, top, DRAG * dt);
    } else if (input.throttle < 0) {
      forward =
        forward > -REVERSE_SPEED ? Math.max(forward - accel * dt * (forward > 0 ? 2 : 1), -REVERSE_SPEED) : forward;
    } else {
      const drag = useGameStore.getState().activeZone ? ZONE_DRAG : DRAG;
      forward = approach(forward, 0, drag * dt);
    }
    // Agarre lateral: con freno se desliza más (derrape)
    lateral *= Math.exp(-(input.brake ? 3 : inWater ? WATER_GRIP : GRIP) * dt);

    // Flotación: un muelle lleva el coche a su altura (suelo o fondo del agua)
    const vy = Math.max(-HOVER_MAX_VY, Math.min(HOVER_MAX_VY, (ride - pos.y) * HOVER_SPRING));
    const next = { x: fx * forward + rx * lateral, y: vy, z: fz * forward + rz * lateral };
    // Mar abierto: lejos de las dos islas se anula la velocidad que aleja de la más cercana
    if (inDinoWorld(pos.x, pos.z)) {
      // Mar alrededor de la isla de los dinosaurios
      if (-dinoShoreDistance(pos.x, pos.z) > DINO_SEA_LIMIT) stopLeaving(next, pos, DINO_CENTER[0], DINO_CENTER[1]);
    } else if (inWater) {
      const mainOut = -shoreDistance(pos.x, pos.z) - SEA_LIMIT;
      const microOut = -microShoreDistance(pos.x, pos.z) - MICRO_SEA_LIMIT;
      if (mainOut > 0 && microOut > 0) {
        if (mainOut < microOut) stopLeaving(next, pos, ISLAND_CENTER[0], ISLAND_CENTER[1]);
        else stopLeaving(next, pos, MICRO_CENTER[0], MICRO_CENTER[1]);
      }
    }
    rb.setLinvel(next, true);
    const steerFactor = Math.min(Math.abs(forward) / 5, 1) * (forward < 0 ? -1 : 1);
    rb.setAngvel({ x: 0, y: input.steer * STEER_RATE * steerFactor, z: 0 }, true);

    gameRefs.lastVelocity = next;
    recordCarVelocity(next);
    gameRefs.heading = yaw;
    gameRefs.boost = input.boost && input.throttle > 0;
    drive.current = { steer: input.steer, throttle: input.throttle, boost: input.boost, forward };
  });

  // Inclinación visual en curvas y al acelerar, y flotación
  useFrame((state, rawDelta) => {
    const m = model.current;
    if (!m) return;
    const dt = Math.min(rawDelta, 0.1);
    const d = drive.current;
    const crash = gameRefs.crash;
    if (crash?.duration) {
      // Voltereta completa durante el vuelo, girando alrededor del centro del coche
      const k = Math.min(crash.t / crash.duration, 1);
      const angle = crash.flip * Math.PI * 2 * (1 - Math.pow(1 - k, 2));
      m.rotation.set(angle, 0, 0);
      m.position.set(0, 0.18 + FLIP_PIVOT - FLIP_PIVOT * Math.cos(angle), -FLIP_PIVOT * Math.sin(angle));
      return;
    }
    // Tras la voltereta el ángulo puede quedar en ±2π: se normaliza para no deshacerla
    m.rotation.x = Math.atan2(Math.sin(m.rotation.x), Math.cos(m.rotation.x));
    m.position.z = 0;
    const speedRatio = Math.min(Math.abs(d.forward) / MAX_SPEED, 1.5);
    m.rotation.z += (-d.steer * speedRatio * 0.12 - m.rotation.z) * Math.min(1, dt * 8);
    m.rotation.x += (-d.throttle * 0.04 * (d.boost ? 2 : 1) - m.rotation.x) * Math.min(1, dt * 5);
    m.position.y = 0.18 + Math.sin(state.clock.elapsedTime * (gameRefs.water.submerged ? 1.6 : 3.2)) * 0.04;
    if (glow.current) {
      // Bajo el agua el halo brilla más y se agranda: se ve el coche a través del agua
      const sub = gameRefs.water.submerged;
      glow.current.material.opacity = sub ? 1 : d.boost ? 0.85 : 0.55;
      glow.current.scale.setScalar(sub ? 1.8 : 1);
    }
  });

  return (
    <>
    <RigidBody
      ref={body}
      name="car"
      colliders={false}
      position={[CAR_SPAWN.x, 0.3, CAR_SPAWN.z]}
      rotation={[0, CAR_SPAWN.yaw, 0]}
      enabledRotations={[false, true, false]}
      linearDamping={0.1}
      gravityScale={0}
      canSleep={false}
      ccd
    >
      <RoundCuboidCollider
        args={[0.8, 0.25, 1.75, 0.1]}
        position={[0, 0.35 + CLEARANCE, 0]}
        density={2}
        friction={0}
        frictionCombineRule={CoefficientCombineRule.Min}
        restitution={0.15}
        collisionGroups={groups.car}
      />
      <CarModel ref={model} glow={glow} />
    </RigidBody>
    <Splash />
    <Sparks />
    <Bubbles />
    </>
  );
};

export default Car;
