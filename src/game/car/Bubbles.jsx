import { useLayoutEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { AdditiveBlending, MeshBasicMaterial, Object3D } from "three";
import { WATER_LEVEL } from "../config/islandShape";
import { neon } from "../world/materials";
import { gameRefs } from "../store/useGameStore";

const POOL = 160;
const BUBBLE_LIFE = 2.2;
const FOAM_LIFE = 0.7;
const FOAM_GRAVITY = 9;
const dummy = new Object3D();
const createPool = () =>
  Array.from({ length: POOL }, () => ({ alive: false, foam: false, age: 0, life: 1, p: [0, 0, 0], v: [0, 0, 0], size: 0.1 }));

// Fuera del componente: aleatorios para la emisión
const spread = (amount) => (Math.random() - 0.5) * amount;
const between = (a, b) => a + Math.random() * (b - a);

// Estela del modo submarino: burbujas que suben desde la parte de atrás del
// coche hasta la superficie, y espuma que salpica cuando va a flor de agua.
// Lee gameRefs.water (lo escribe Car.jsx) y la posición del coche.
const Bubbles = () => {
  const mesh = useRef(null);
  // Estado mutable por frame: en un ref, no en estado de React
  const pool = useRef(null);
  const emit = useRef({ carry: 0, next: 0 });
  const material = useMemo(
    () =>
      new MeshBasicMaterial({
        color: neon("#bff8ff", 1.3),
        toneMapped: false,
        transparent: true,
        opacity: 0.75,
        blending: AdditiveBlending,
        depthWrite: false,
      }),
    []
  );

  useLayoutEffect(() => {
    mesh.current.count = 0;
  }, []);

  useFrame((_, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    const car = gameRefs.car;
    const water = gameRefs.water;
    const e = emit.current;
    if (!pool.current) pool.current = createPool();
    const particles = pool.current;

    // Emisión: más partículas cuanto más rápido va (y unas pocas quieto bajo el agua)
    if (car && water.inWater) {
      const pos = car.translation();
      const vel = car.linvel();
      const speed = Math.hypot(vel.x, vel.z);
      const rate = water.submerged ? 6 + speed * 6 : speed > 1.5 ? speed * 7 : 0;
      e.carry += rate * dt;
      const fx = Math.sin(gameRefs.heading);
      const fz = Math.cos(gameRefs.heading);
      while (e.carry >= 1) {
        e.carry -= 1;
        const q = particles[e.next];
        e.next = (e.next + 1) % POOL;
        const side = spread(1.4);
        const back = between(1.2, 2.1);
        q.alive = true;
        q.age = 0;
        q.foam = !water.submerged;
        q.p[0] = pos.x - fx * back - fz * side;
        q.p[2] = pos.z - fz * back + fx * side;
        if (q.foam) {
          // Espuma: salta hacia los lados y cae en la superficie
          q.life = FOAM_LIFE * between(0.6, 1);
          q.p[1] = WATER_LEVEL + 0.05;
          const out = Math.sign(side || 1) * between(0.8, 2.2);
          q.v[0] = -fz * out - fx * speed * 0.15;
          q.v[1] = between(1.2, 2.8);
          q.v[2] = fx * out - fz * speed * 0.15;
          q.size = between(0.07, 0.15);
        } else {
          // Burbuja: sube balanceándose hasta la superficie
          q.life = BUBBLE_LIFE;
          q.p[1] = pos.y + between(0.3, 0.9);
          q.v[0] = -fx * speed * 0.12 + spread(0.4);
          q.v[1] = between(0.9, 1.8);
          q.v[2] = -fz * speed * 0.12 + spread(0.4);
          q.size = between(0.05, 0.13);
        }
      }
    } else {
      e.carry = 0;
    }

    // Movimiento y dibujo
    let count = 0;
    const m = mesh.current;
    particles.forEach((q, i) => {
      if (!q.alive) return;
      q.age += dt;
      if (q.foam) {
        q.v[1] -= FOAM_GRAVITY * dt;
      } else {
        // Balanceo lateral y frenado del empuje inicial
        q.v[0] *= Math.exp(-1.5 * dt);
        q.v[2] *= Math.exp(-1.5 * dt);
        q.p[0] += Math.sin(q.age * 7 + i) * 0.25 * dt;
      }
      q.p[0] += q.v[0] * dt;
      q.p[1] += q.v[1] * dt;
      q.p[2] += q.v[2] * dt;
      const surfaced = !q.foam && q.p[1] > WATER_LEVEL - 0.05;
      const sunk = q.foam && q.p[1] < WATER_LEVEL;
      if (q.age > q.life || surfaced || sunk) {
        q.alive = false;
        return;
      }
      const t = q.age / q.life;
      const size = q.foam ? q.size * (1 - t * 0.6) : q.size * (1 + t * 1.2);
      dummy.position.set(q.p[0], q.p[1], q.p[2]);
      dummy.scale.setScalar(size);
      dummy.updateMatrix();
      m.setMatrixAt(count, dummy.matrix);
      count += 1;
    });
    m.count = count;
    if (count) m.instanceMatrix.needsUpdate = true;
  });

  return (
    <instancedMesh ref={mesh} args={[undefined, material, POOL]} frustumCulled={false}>
      <sphereGeometry args={[1, 8, 6]} />
    </instancedMesh>
  );
};

export default Bubbles;
