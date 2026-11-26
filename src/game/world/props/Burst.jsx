import { useLayoutEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { CuboidCollider, InstancedRigidBodies } from "@react-three/rapier";
import { BoxGeometry, Color, MeshStandardMaterial } from "three";
import { groups } from "../../config/collisionGroups";

// Trozos que salen disparados: basura de las canecas y vidrios de las paradas
const KINDS = {
  trash: {
    count: 9,
    geometry: new BoxGeometry(0.2, 0.14, 0.2),
    material: new MeshStandardMaterial({ color: "#ffffff", roughness: 0.6 }),
    colors: ["#e8e2ff", "#ff4d6d", "#39ff88", "#ffe14d", "#7df9ff"],
    spread: 3,
    up: 4,
  },
  glass: {
    count: 14,
    geometry: new BoxGeometry(0.34, 0.02, 0.26),
    material: new MeshStandardMaterial({
      color: "#7df9ff",
      emissive: "#00f0ff",
      emissiveIntensity: 0.7,
      metalness: 0.3,
      roughness: 0.05,
      transparent: true,
      opacity: 0.7,
    }),
    spread: 4,
    up: 3,
  },
};

const Burst = ({ kind, origin, velocity }) => {
  const def = KINDS[kind];
  const bodies = useRef(null);
  const mesh = useRef(null);
  const launched = useRef(false);

  // Posiciones iniciales repartidas en espiral alrededor del punto de choque
  const instances = useMemo(
    () =>
      Array.from({ length: def.count }, (_, i) => {
        const a = i * 2.4;
        const r = 0.15 + (i % 3) * 0.12;
        return {
          key: i,
          position: [origin[0] + Math.cos(a) * r, origin[1] + (i % 4) * 0.12, origin[2] + Math.sin(a) * r],
          rotation: [a, a * 0.5, 0],
        };
      }),
    [def, origin]
  );
  const colliders = useMemo(() => {
    const p = def.geometry.parameters;
    return [
      <CuboidCollider
        key="piece"
        args={[p.width / 2, Math.max(p.height / 2, 0.03), p.depth / 2]}
        density={0.3}
        friction={0.8}
        restitution={0.25}
        collisionGroups={groups.piece}
      />,
    ];
  }, [def]);

  useLayoutEffect(() => {
    if (!def.colors || !mesh.current) return;
    const color = new Color();
    for (let i = 0; i < def.count; i++) {
      mesh.current.setColorAt(i, color.set(def.colors[i % def.colors.length]));
    }
    mesh.current.instanceColor.needsUpdate = true;
  }, [def]);

  useFrame(() => {
    const list = bodies.current;
    if (launched.current || !list || list.some((b) => !b)) return;
    list.forEach((rb, i) => {
      const a = i * 2.4;
      rb.setLinvel(
        {
          x: velocity[0] * 0.5 + Math.cos(a) * def.spread * (0.5 + Math.random()),
          y: def.up * (0.6 + Math.random()),
          z: velocity[2] * 0.5 + Math.sin(a) * def.spread * (0.5 + Math.random()),
        },
        true
      );
      rb.setAngvel({ x: (Math.random() - 0.5) * 16, y: (Math.random() - 0.5) * 16, z: (Math.random() - 0.5) * 16 }, true);
    });
    launched.current = true;
  });

  return (
    <InstancedRigidBodies ref={bodies} instances={instances} colliders={false} colliderNodes={colliders}>
      <instancedMesh ref={mesh} args={[def.geometry, def.material, def.count]} frustumCulled={false} />
    </InstancedRigidBodies>
  );
};

export default Burst;
