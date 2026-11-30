import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { useRapier } from "@react-three/rapier";
import { Quaternion, Vector3 } from "three";
import { MAP_HALF } from "../../config/cityLayout";
import { crashAt, gameRefs, getImpactVelocity } from "../../store/useGameStore";

const RESET_AFTER = 6;
const RESET_TIME = 0.7;

const tmpVec = new Vector3();
const tmpQuat = new Quaternion();
const UP = new Vector3(0, 1, 0);

const isCar = (other) => other.rigidBodyObject?.name === "car";

const carIsNear = (x, z, radius) => {
  const car = gameRefs.car;
  if (!car) return false;
  const p = car.translation();
  return Math.hypot(p.x - x, p.z - z) < radius;
};

// Objeto que el coche puede tumbar: quieto (fixed) hasta el golpe; entonces
// sale volando con física y, pasados unos segundos, vuelve solo a su sitio.
// `data`: { x, y, z, yaw }. `def`: minSpeed, carry, lift, liftScale, topple, spin, shake,
// crash (el coche rebota si iba rápido hacia el objeto).
// `onKnock(velocity)`, `onFrame(timer)` (mientras está caído) y `onReset()` son opcionales.
export const useKnockable = (data, def, { onKnock, onFrame, onReset } = {}) => {
  const body = useRef(null);
  const homeQuat = useMemo(() => new Quaternion().setFromAxisAngle(UP, data.yaw), [data.yaw]);
  const st = useRef({ mode: "idle", timer: 0, t: 0, from: new Vector3(), fromQ: new Quaternion() });
  const { rapier } = useRapier();
  const y = data.y ?? 0;

  const handleHit = ({ other }) => {
    const s = st.current;
    const rb = body.current;
    if (!rb || s.mode !== "idle" || !isCar(other)) return;
    const v = getImpactVelocity();
    if (v.speed < def.minSpeed) return;

    const carPos = other.rigidBody.translation();
    let dx = data.x - carPos.x;
    let dz = data.z - carPos.z;
    const len = Math.hypot(dx, dz) || 1;
    dx /= len;
    dz /= len;
    const push = 1.5 + v.speed * 0.2;

    rb.setBodyType(rapier.RigidBodyType.Dynamic, true);
    rb.setLinvel(
      {
        x: v.x * def.carry + dx * push,
        y: def.lift + v.speed * (def.liftScale ?? 0),
        z: v.z * def.carry + dz * push,
      },
      true
    );
    // Los objetos altos se vuelcan hacia donde los empuja el coche
    const dirX = v.speed > 0.1 ? v.x / v.speed : dx;
    const dirZ = v.speed > 0.1 ? v.z / v.speed : dz;
    const topple = def.topple ?? 0;
    rb.setAngvel(
      {
        x: dirZ * topple + (Math.random() - 0.5) * def.spin,
        y: (Math.random() - 0.5) * def.spin,
        z: -dirX * topple + (Math.random() - 0.5) * def.spin,
      },
      true
    );

    s.mode = "knocked";
    s.timer = 0;
    gameRefs.shake = Math.max(gameRefs.shake, def.shake);
    gameRefs.propHits += 1;
    onKnock?.(v);
    if (def.crash) crashAt(data.x, data.z, other);
  };

  useFrame((_, rawDelta) => {
    const s = st.current;
    const rb = body.current;
    if (s.mode === "idle" || !rb) return;
    const dt = Math.min(rawDelta, 0.1);
    s.timer += dt;

    if (s.mode === "knocked") {
      onFrame?.(s.timer);
      const p = rb.translation();
      const lost = p.y < -6 || Math.abs(p.x) > MAP_HALF + 6 || Math.abs(p.z) > MAP_HALF + 6;
      if (lost || (s.timer > RESET_AFTER && !carIsNear(data.x, data.z, 5))) {
        const r = rb.rotation();
        s.from.set(p.x, p.y, p.z);
        s.fromQ.set(r.x, r.y, r.z, r.w);
        rb.setBodyType(rapier.RigidBodyType.KinematicPositionBased, true);
        s.mode = "resetting";
        s.t = 0;
      }
      return;
    }

    // Vuelve a su sitio con un pequeño arco
    s.t = Math.min(1, s.t + dt / RESET_TIME);
    const e = 1 - Math.pow(1 - s.t, 3);
    tmpVec.set(data.x, y, data.z).lerp(s.from, 1 - e);
    tmpVec.y += Math.sin(Math.PI * e) * 0.8;
    rb.setNextKinematicTranslation(tmpVec);
    rb.setNextKinematicRotation(tmpQuat.copy(s.fromQ).slerp(homeQuat, e));
    if (s.t >= 1) {
      rb.setBodyType(rapier.RigidBodyType.Fixed, true);
      rb.setTranslation({ x: data.x, y, z: data.z }, true);
      rb.setRotation(homeQuat, true);
      s.mode = "idle";
      onReset?.();
    }
  });

  return { body, handleHit };
};
