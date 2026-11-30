import { useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { Matrix4, Quaternion, Vector3 } from "three";
import { consumeImpact, gameRefs, getImpactVelocity } from "../../store/useGameStore";

// Árboles que el coche tumba con el turbo. Los árboles son instancias de
// InstancedMesh con colliders en un cuerpo fijo: al chocar con turbo y rápido,
// se apaga el collider de ese árbol (el coche sigue de largo), el árbol cae
// girando sobre su base en la dirección del coche y, pasado un rato, se levanta.
//
// `meshRefs`: refs de las InstancedMesh que forman el árbol (tronco, copa...).
// Devuelve `hit(payload, index, x, y, z)` para onCollisionEnter: true si lo tumbó
// (si no, el llamador sigue con crashAt).

const TOPPLE_SPEED = 12;
const FALL_TIME = 0.85;
const LIE_TIME = 9;
const RISE_TIME = 1.2;
const FLAT = Math.PI / 2 - 0.06; // queda casi horizontal (apoyado en la copa)

const pivot = new Vector3();
const axis = new Vector3();
const quat = new Quaternion();
const rot = new Matrix4();
const toPivot = new Matrix4();
const fromPivot = new Matrix4();
const out = new Matrix4();

const carNear = (x, z, r) => {
  const car = gameRefs.car;
  if (!car) return false;
  const p = car.translation();
  return Math.hypot(p.x - x, p.z - z) < r;
};

// Ángulo de caída en el instante t (cae acelerando y rebota un poco)
const fallAngle = (t) => {
  if (t < FALL_TIME) {
    const k = t / FALL_TIME;
    return FLAT * k * k;
  }
  const b = t - FALL_TIME;
  return FLAT - Math.max(0, Math.sin(b * 12) * 0.12 * Math.exp(-b * 6));
};

export const useTreeFall = (meshRefs) => {
  const fallen = useRef(null);

  const hit = (payload, index, x, y, z) => {
    if (!gameRefs.boost || payload.other?.rigidBodyObject?.name !== "car") return false;
    const v = getImpactVelocity();
    if (v.speed < TOPPLE_SPEED) return false;
    if (!fallen.current) fallen.current = new Map();
    if (fallen.current.has(index)) return true;
    const collider = payload.target?.collider;
    collider?.setEnabled(false);
    const bases = meshRefs.map((ref) => {
      const m = new Matrix4();
      ref.current?.getMatrixAt(index, m);
      return m;
    });
    fallen.current.set(index, { t: 0, dx: v.x / v.speed, dz: v.z / v.speed, x, y, z, bases, collider, angle: 0, rise: -1 });
    // El coche sigue de largo con casi todo su impulso
    payload.other.rigidBody?.setLinvel({ x: v.x * 0.85, y: 0, z: v.z * 0.85 }, true);
    consumeImpact();
    gameRefs.shake = Math.max(gameRefs.shake, 0.4);
    gameRefs.propHits += 1;
    return true;
  };

  useFrame((_, rawDelta) => {
    const map = fallen.current;
    if (!map || map.size === 0) return;
    const dt = Math.min(rawDelta, 0.1);
    map.forEach((f, index) => {
      f.t += dt;
      if (f.rise < 0) {
        f.angle = fallAngle(f.t);
        if (f.t > LIE_TIME && !carNear(f.x, f.z, 7)) f.rise = 0;
      } else {
        f.rise = Math.min(1, f.rise + dt / RISE_TIME);
        const e = 1 - Math.pow(1 - f.rise, 3);
        f.angle = FLAT * (1 - e);
      }
      // Gira alrededor de la base, sobre el eje perpendicular a la dirección del coche
      pivot.set(f.x, f.y, f.z);
      axis.set(f.dz, 0, -f.dx);
      quat.setFromAxisAngle(axis, f.angle);
      rot.makeRotationFromQuaternion(quat);
      toPivot.makeTranslation(pivot.x, pivot.y, pivot.z);
      fromPivot.makeTranslation(-pivot.x, -pivot.y, -pivot.z);
      meshRefs.forEach((ref, k) => {
        const mesh = ref.current;
        if (!mesh) return;
        out.copy(toPivot).multiply(rot).multiply(fromPivot).multiply(f.bases[k]);
        mesh.setMatrixAt(index, out);
        mesh.instanceMatrix.needsUpdate = true;
      });
      if (f.rise >= 1) {
        f.collider?.setEnabled(true);
        map.delete(index);
      }
    });
  });

  return hit;
};
