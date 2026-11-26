import { useEffect, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { CoefficientCombineRule, CuboidCollider, RigidBody, useBeforePhysicsStep } from "@react-three/rapier";
import CarModel from "./CarModel";
import { useCarControls } from "./useCarControls";
import { CAR_SPAWN, nearestRoadPoint } from "../config/cityLayout";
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

const approach = (value, target, step) =>
  value < target ? Math.min(value + step, target) : Math.max(value - step, target);

const Car = () => {
  const body = useRef(null);
  const model = useRef(null);
  const glow = useRef(null);
  const resetHeld = useRef(false);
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

    if (pos.y < -5) {
      placeCar(CAR_SPAWN.x, CAR_SPAWN.z, CAR_SPAWN.yaw);
      return;
    }
    if (input.reset && !resetHeld.current) {
      const [x, z] = nearestRoadPoint(pos.x, pos.z);
      placeCar(x, z, yaw);
      resetHeld.current = true;
      return;
    }
    resetHeld.current = input.reset;

    const v = rb.linvel();
    detectImpact(v);
    let forward = v.x * fx + v.z * fz;
    let lateral = v.x * rx + v.z * rz;
    const maxSpeed = input.boost ? BOOST_SPEED : MAX_SPEED;
    const accel = input.boost ? BOOST_ACCEL : ACCEL;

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
    lateral *= Math.exp(-(input.brake ? 3 : GRIP) * dt);

    const next = { x: fx * forward + rx * lateral, y: Math.min(v.y, 2), z: fz * forward + rz * lateral };
    rb.setLinvel(next, true);
    const steerFactor = Math.min(Math.abs(forward) / 5, 1) * (forward < 0 ? -1 : 1);
    rb.setAngvel({ x: 0, y: input.steer * STEER_RATE * steerFactor, z: 0 }, true);

    gameRefs.lastVelocity = next;
    recordCarVelocity(next);
    gameRefs.heading = yaw;
    drive.current = { steer: input.steer, throttle: input.throttle, boost: input.boost, forward };
  });

  // Inclinación visual en curvas y al acelerar, y flotación
  useFrame((state, rawDelta) => {
    const m = model.current;
    if (!m) return;
    const dt = Math.min(rawDelta, 0.1);
    const d = drive.current;
    const speedRatio = Math.min(Math.abs(d.forward) / MAX_SPEED, 1.5);
    m.rotation.z += (-d.steer * speedRatio * 0.12 - m.rotation.z) * Math.min(1, dt * 8);
    m.rotation.x += (-d.throttle * 0.04 * (d.boost ? 2 : 1) - m.rotation.x) * Math.min(1, dt * 5);
    m.position.y = 0.18 + Math.sin(state.clock.elapsedTime * 3.2) * 0.04;
    if (glow.current) glow.current.material.opacity = d.boost ? 0.85 : 0.55;
  });

  return (
    <RigidBody
      ref={body}
      name="car"
      colliders={false}
      position={[CAR_SPAWN.x, 0.3, CAR_SPAWN.z]}
      rotation={[0, CAR_SPAWN.yaw, 0]}
      enabledRotations={[false, true, false]}
      linearDamping={0.1}
      canSleep={false}
      ccd
    >
      <CuboidCollider
        args={[0.9, 0.35, 1.85]}
        position={[0, 0.35, 0]}
        density={2}
        friction={0}
        frictionCombineRule={CoefficientCombineRule.Min}
        restitution={0.15}
        collisionGroups={groups.car}
      />
      <CarModel ref={model} glow={glow} />
    </RigidBody>
  );
};

export default Car;
