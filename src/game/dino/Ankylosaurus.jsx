import { memo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { CuboidCollider, RigidBody } from "@react-three/rapier";
import { groups } from "../config/collisionGroups";
import { gameRefs, getImpactVelocity, spinCar } from "../store/useGameStore";
import { approach, carInfo, isCar, isDinoArea, placeKinematic, randomIn, stepForward, toastEvery, turnToward } from "./dinoLogic";
import { AnkyModel } from "./dinoModels";

// Anquilosaurio: acorazado y lento. El coche choca con él como con una pared;
// si llega rápido, le da un coletazo con la maza y el coche sale girando como
// un trompo, sin control.

const WALK_SPEED = 1.8;
const SPIN_SPEED = 6; // velocidad hacia él a partir de la que da el coletazo
const SWING_TIME = 0.7;
const COOLDOWN = 1.2;

const Ankylosaurus = ({ data }) => {
  const body = useRef(null);
  const tailRef = useRef(null);
  const legFLRef = useRef(null);
  const legFRRef = useRef(null);
  const legBLRef = useRef(null);
  const legBRRef = useRef(null);
  const st = useRef(null);

  const ensureState = () => {
    if (!st.current) {
      st.current = {
        pos: { x: data.start[0], z: data.start[1] },
        yaw: Math.random() * Math.PI * 2,
        speed: 0,
        target: [...data.start],
        pause: Math.random() * 3,
        swing: -1, // tiempo desde el último coletazo (-1 = ninguno)
        swingSide: 1,
        cooldown: 0,
        phase: Math.random() * 6,
      };
      gameRefs.dino.all[`anky${data.id}`] = st.current;
    }
    return st.current;
  };

  const handleCollision = ({ other }) => {
    if (!isCar(other)) return;
    const s = ensureState();
    if (s.cooldown > 0) return;
    const carPos = other.rigidBody.translation();
    let nx = carPos.x - s.pos.x;
    let nz = carPos.z - s.pos.z;
    const len = Math.hypot(nx, nz) || 1;
    nx /= len;
    nz /= len;
    const v = getImpactVelocity();
    const toward = -(v.x * nx + v.z * nz);
    if (toward < SPIN_SPEED) return;
    if (!spinCar(nx, nz, toward)) return;
    // La cola barre hacia el lado del coche
    const fx = Math.sin(s.yaw);
    const fz = Math.cos(s.yaw);
    s.swingSide = fx * nz - fz * nx > 0 ? -1 : 1;
    s.swing = 0;
    s.cooldown = COOLDOWN;
    toastEvery("ankySpin", 5);
  };

  useFrame((state, rawDelta) => {
    const rb = body.current;
    if (!rb || !isDinoArea()) return;
    const s = ensureState();
    const dt = Math.min(rawDelta, 0.1);
    const t = state.clock.elapsedTime;
    s.cooldown = Math.max(0, s.cooldown - dt);
    const car = carInfo();
    // Se detiene si el coche está pegado (para no empujarlo)
    const carClose = car && Math.hypot(car.x - s.pos.x, car.z - s.pos.z) < 5;

    const dx = s.target[0] - s.pos.x;
    const dz = s.target[1] - s.pos.z;
    if (carClose || s.swing >= 0 || Math.hypot(dx, dz) < 0.8) {
      s.speed = approach(s.speed, 0, 3 * dt);
      if (!carClose && s.swing < 0) {
        s.pause -= dt;
        if (s.pause <= 0) {
          s.target = randomIn(data.home, 1);
          s.pause = 2 + Math.random() * 5;
        }
      }
    } else {
      s.yaw = turnToward(s.yaw, Math.atan2(dx, dz), 0.9 * dt);
      s.speed = approach(s.speed, WALK_SPEED, 2 * dt);
    }
    if (!stepForward(s.pos, s.yaw, s.speed, dt)) s.target = randomIn(data.home, 0.5);
    placeKinematic(rb, s.pos, s.yaw);

    s.phase += dt * (1.2 + s.speed * 1.6);
    const swing = Math.sin(s.phase) * 0.35 * Math.min(1, s.speed / WALK_SPEED);
    if (legFLRef.current) legFLRef.current.rotation.x = swing;
    if (legBRRef.current) legBRRef.current.rotation.x = swing;
    if (legFRRef.current) legFRRef.current.rotation.x = -swing;
    if (legBLRef.current) legBLRef.current.rotation.x = -swing;
    if (tailRef.current) {
      let tail = Math.sin(t * 1.1 + s.phase * 0.4) * 0.15;
      if (s.swing >= 0) {
        s.swing += dt;
        const k = Math.min(1, s.swing / SWING_TIME);
        tail = s.swingSide * Math.sin(Math.PI * k) * 1.2;
        if (k >= 1) s.swing = -1;
      }
      tailRef.current.rotation.y = tail;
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
        args={[1.3, 0.8, 2.4]}
        position={[0, 1.0, 0.1]}
        collisionGroups={groups.building}
        onCollisionEnter={handleCollision}
      />
      <AnkyModel tailRef={tailRef} legFLRef={legFLRef} legFRRef={legFRRef} legBLRef={legBLRef} legBRRef={legBRRef} />
    </RigidBody>
  );
};

export default memo(Ankylosaurus);
