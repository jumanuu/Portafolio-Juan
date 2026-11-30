import { useLayoutEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { AdditiveBlending, BoxGeometry, Color, MeshBasicMaterial, Object3D, SphereGeometry } from "three";
import { gameRefs } from "../store/useGameStore";
import { neon } from "../world/materials";

// Chispas del coche: una ráfaga al recibir el mordisco del T-Rex (gameRefs.sparks
// = { x, y, z, nx, nz, id }) y un reguero mientras vuela con gameRefs.crash.sparks.
const POOL = 160;
const BURST = 70;
const GRAVITY = 18;
const TRAIL_TIME = 1.1; // segundos de vuelo que suelta chispas
const FLASH_TIME = 0.25;
const SPARK = new BoxGeometry(0.06, 0.06, 1);
const FLASH = new SphereGeometry(1, 12, 8);
const COLORS = ["#fff4b0", "#ffd24d", "#ff9a2a", "#ffffff"].map((c) => new Color(c).multiplyScalar(2.2));
const dummy = new Object3D();

const Sparks = () => {
  const mesh = useRef(null);
  const flash = useRef(null);
  const st = useRef(null);
  const materials = useMemo(
    () => ({
      spark: new MeshBasicMaterial({ color: "#ffffff", toneMapped: false, transparent: true, blending: AdditiveBlending, depthWrite: false }),
      flash: new MeshBasicMaterial({
        color: neon("#ffd27a", 2),
        toneMapped: false,
        transparent: true,
        blending: AdditiveBlending,
        depthWrite: false,
      }),
    }),
    []
  );

  useLayoutEffect(() => {
    const m = mesh.current;
    for (let i = 0; i < POOL; i++) m.setColorAt(i, COLORS[i % COLORS.length]);
    m.instanceColor.needsUpdate = true;
    m.count = 0;
  }, []);

  useFrame((_, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    if (!st.current) {
      st.current = {
        id: null,
        next: 0,
        flash: FLASH_TIME,
        fx: 0,
        fy: 0,
        fz: 0,
        p: Array.from({ length: POOL }, () => ({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, life: 0, max: 1 })),
      };
    }
    const s = st.current;
    const emit = (x, y, z, vx, vy, vz, life) => {
      const p = s.p[s.next];
      s.next = (s.next + 1) % POOL;
      Object.assign(p, { x, y, z, vx, vy, vz, life, max: life });
    };

    // Ráfaga del mordisco: hacia arriba y hacia los lados, sobre todo de vuelta hacia los dientes
    const burst = gameRefs.sparks;
    if (burst && burst.id !== s.id) {
      s.id = burst.id;
      s.flash = 0;
      s.fx = burst.x;
      s.fy = burst.y;
      s.fz = burst.z;
      for (let i = 0; i < BURST; i++) {
        const a = Math.random() * Math.PI * 2;
        const out = 3 + Math.random() * 9;
        emit(
          burst.x,
          burst.y,
          burst.z,
          Math.cos(a) * out - burst.nx * 4,
          2 + Math.random() * 9,
          Math.sin(a) * out - burst.nz * 4,
          0.4 + Math.random() * 0.6
        );
      }
    }
    // Reguero durante el vuelo
    const crash = gameRefs.crash;
    const car = gameRefs.car;
    if (crash?.sparks && crash.t < TRAIL_TIME && car) {
      const c = car.translation();
      const n = 3;
      for (let i = 0; i < n; i++) {
        emit(
          c.x + (Math.random() - 0.5) * 1.4,
          c.y + 0.4 + Math.random() * 0.6,
          c.z + (Math.random() - 0.5) * 1.4,
          (Math.random() - 0.5) * 6 - crash.vx * 0.3,
          Math.random() * 4,
          (Math.random() - 0.5) * 6 - crash.vz * 0.3,
          0.3 + Math.random() * 0.4
        );
      }
    }

    // Movimiento y dibujo: cada chispa se estira en la dirección en que vuela
    const m = mesh.current;
    let count = 0;
    s.p.forEach((p) => {
      if (p.life <= 0) return;
      p.life -= dt;
      p.vy -= GRAVITY * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      if (p.life <= 0) return;
      const speed = Math.hypot(p.vx, p.vy, p.vz);
      const k = p.life / p.max;
      dummy.position.set(p.x, p.y, p.z);
      dummy.lookAt(p.x + p.vx, p.y + p.vy, p.z + p.vz);
      dummy.scale.set(0.6 + k, 0.6 + k, Math.min(1.2, 0.08 + speed * 0.05) * k);
      dummy.updateMatrix();
      m.setMatrixAt(count, dummy.matrix);
      m.setColorAt(count, COLORS[count % COLORS.length]);
      count++;
    });
    m.count = count;
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;

    // Destello en el punto del mordisco
    const f = flash.current;
    if (s.flash < FLASH_TIME) {
      s.flash += dt;
      const k = Math.min(1, s.flash / FLASH_TIME);
      f.visible = true;
      f.position.set(s.fx, s.fy, s.fz);
      f.scale.setScalar(0.6 + k * 2.4);
      f.material.opacity = 1 - k;
    } else {
      f.visible = false;
    }
  });

  return (
    <>
      <instancedMesh ref={mesh} args={[SPARK, materials.spark, POOL]} frustumCulled={false} />
      <mesh ref={flash} geometry={FLASH} material={materials.flash} visible={false} />
    </>
  );
};

export default Sparks;
