import { useLayoutEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { AdditiveBlending, MeshBasicMaterial, Object3D } from "three";
import { WATER_LEVEL } from "../config/islandShape";
import { neon } from "../world/materials";
import { gameRefs } from "../store/useGameStore";

const DROPS = 26;
const LIFE = 1.3;
const GRAVITY = 14;
const dummy = new Object3D();

// Salpicadura cuando el coche cae al agua: un anillo que se expande y gotas.
// Lee gameRefs.splash ({ x, z, id }) que escribe Car.jsx.
const Splash = () => {
  const drops = useRef(null);
  const ring = useRef(null);
  const state = useRef({ id: null, t: LIFE, x: 0, z: 0 });
  const velocities = useMemo(() => Array.from({ length: DROPS }, () => [0, 0, 0]), []);
  const materials = useMemo(
    () => ({
      drop: new MeshBasicMaterial({ color: neon("#9ff6ff", 1.6), toneMapped: false }),
      ring: new MeshBasicMaterial({
        color: neon("#7df9ff", 1.4),
        toneMapped: false,
        transparent: true,
        blending: AdditiveBlending,
        depthWrite: false,
      }),
    }),
    []
  );

  useLayoutEffect(() => {
    drops.current.count = 0;
  }, []);

  useFrame((_, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    const s = state.current;
    const splash = gameRefs.splash;
    if (splash && splash.id !== s.id) {
      s.id = splash.id;
      s.t = 0;
      s.x = splash.x;
      s.z = splash.z;
      velocities.forEach((v) => {
        const a = Math.random() * Math.PI * 2;
        const out = 1.5 + Math.random() * 3;
        v[0] = Math.cos(a) * out;
        v[1] = 4 + Math.random() * 5;
        v[2] = Math.sin(a) * out;
      });
    }
    const mesh = drops.current;
    if (s.t >= LIFE) {
      mesh.count = 0;
      ring.current.visible = false;
      return;
    }
    s.t += dt;
    const t = s.t;
    mesh.count = DROPS;
    velocities.forEach((v, i) => {
      const y = WATER_LEVEL + v[1] * t - 0.5 * GRAVITY * t * t;
      const size = y < WATER_LEVEL ? 0 : 0.18 * (1 - t / LIFE) + 0.05;
      dummy.position.set(s.x + v[0] * t, y, s.z + v[2] * t);
      dummy.scale.setScalar(size);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
    const r = ring.current;
    r.visible = true;
    r.position.set(s.x, WATER_LEVEL + 0.06, s.z);
    r.scale.setScalar(1 + t * 4);
    r.material.opacity = Math.max(0, 1 - t / LIFE);
  });

  return (
    <>
      <instancedMesh ref={drops} args={[undefined, materials.drop, DROPS]} frustumCulled={false}>
        <sphereGeometry args={[1, 6, 4]} />
      </instancedMesh>
      <mesh ref={ring} rotation-x={-Math.PI / 2} material={materials.ring} visible={false}>
        <ringGeometry args={[0.8, 1.1, 32]} />
      </mesh>
    </>
  );
};

export default Splash;
