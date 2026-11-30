import { useMemo } from "react";
import { useFrame } from "@react-three/fiber";
import { CuboidCollider, RigidBody } from "@react-three/rapier";
import { BoxGeometry, BufferGeometry, Color, Float32BufferAttribute, MeshStandardMaterial } from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { city, MAP_HALF } from "../config/cityLayout";
import { groups } from "../config/collisionGroups";
import {
  BEACH_WIDTH,
  LAND_OUTLINE,
  MICRO_LAND_OUTLINE,
  MICRO_SHORE_OUTLINE,
  MOAT_INNER,
  MOAT_OUTER,
  SHORE_DEPTH,
  SHORE_OUTLINE,
  SKILLS_CENTER,
  WATER_LEVEL,
} from "../config/islandShape";
import { getEdgeMaterial } from "./materials";

const WATER_SIZE = MAP_HALF * 2 + 360;
const uniforms = { uTime: { value: 0 } };

// Agua: plano oscuro con oleaje suave (desplazamiento de vértices en el shader)
const createWaterMaterial = () => {
  const material = new MeshStandardMaterial({
    color: "#0b4a72",
    emissive: new Color("#0f6f9f"),
    emissiveIntensity: 0.32,
    roughness: 0.18,
    metalness: 0.55,
    transparent: true,
    opacity: 0.58,
  });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = uniforms.uTime;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nuniform float uTime;")
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
        vec4 wp = modelMatrix * vec4(position, 1.0);
        transformed.z += sin(wp.x * 0.18 + uTime * 1.1) * 0.08 + cos(wp.z * 0.23 + uTime * 0.8) * 0.07;`
      );
  };
  return material;
};

// Línea de espuma donde la arena entra en el agua
const foamGeometry = () => {
  const t = (WATER_LEVEL / -SHORE_DEPTH) * BEACH_WIDTH; // distancia desde la hierba
  const k = t / BEACH_WIDTH;
  const n = LAND_OUTLINE.length;
  const pos = [];
  const y = WATER_LEVEL + 0.04;
  const at = (i) => {
    const [lx, lz] = LAND_OUTLINE[i % n];
    const [sx, sz] = SHORE_OUTLINE[i % n];
    return [lx + (sx - lx) * k, y, lz + (sz - lz) * k];
  };
  for (let i = 0; i < n; i++) pos.push(...at(i), ...at(i + 1));
  // Micro isla del portal (misma proporción de orilla)
  const m = MICRO_LAND_OUTLINE.length;
  const atMicro = (i) => {
    const [lx, lz] = MICRO_LAND_OUTLINE[i % m];
    const [sx, sz] = MICRO_SHORE_OUTLINE[i % m];
    return [lx + (sx - lx) * k, y, lz + (sz - lz) * k];
  };
  for (let i = 0; i < m; i++) pos.push(...atMicro(i), ...atMicro(i + 1));
  [MOAT_INNER + 0.05, MOAT_OUTER - 0.05].forEach((r) => {
    for (let i = 0; i < 96; i++) {
      const a0 = (i / 96) * Math.PI * 2;
      const a1 = ((i + 1) / 96) * Math.PI * 2;
      pos.push(
        SKILLS_CENTER[0] + Math.cos(a0) * r,
        y,
        SKILLS_CENTER[1] + Math.sin(a0) * r,
        SKILLS_CENTER[0] + Math.cos(a1) * r,
        y,
        SKILLS_CENTER[1] + Math.sin(a1) * r
      );
    }
  });
  const g = new BufferGeometry();
  g.setAttribute("position", new Float32BufferAttribute(pos, 3));
  return g;
};

// Muelle de madera con postes (se puede recorrer con el coche)
const Pier = () => {
  const { pier } = city;
  const geometry = useMemo(() => {
    const parts = [];
    const deck = new BoxGeometry(pier.width, 0.18, pier.length);
    deck.translate(0, -0.06, pier.length / 2);
    parts.push(deck);
    for (let s = 3; s <= pier.length; s += 3) {
      [-1, 1].forEach((side) => {
        const post = new BoxGeometry(0.28, 2.6, 0.28);
        post.translate(side * (pier.width / 2 - 0.1), -1.1, s);
        parts.push(post);
      });
    }
    return mergeGeometries(parts);
  }, [pier]);
  const lights = useMemo(() => {
    const pos = [];
    [-1, 1].forEach((side) => {
      const x = side * (pier.width / 2 - 0.1);
      pos.push(x, 0.5, 2, x, 0.5, pier.length);
      for (let s = 3; s <= pier.length; s += 3) pos.push(x, 0.03, s, x, 0.5, s);
    });
    const g = new BufferGeometry();
    g.setAttribute("position", new Float32BufferAttribute(pos, 3));
    return g;
  }, [pier]);

  return (
    <group position={[pier.x, 0, pier.z]} rotation={[0, pier.yaw, 0]}>
      <RigidBody type="fixed" colliders={false}>
        <CuboidCollider
          args={[pier.width / 2, 0.1, pier.length / 2]}
          position={[0, -0.07, pier.length / 2]}
          collisionGroups={groups.ground}
          friction={0.9}
        />
      </RigidBody>
      <mesh geometry={geometry}>
        <meshStandardMaterial color="#4a3326" roughness={0.9} metalness={0.05} emissive="#1a0a20" />
      </mesh>
      <lineSegments geometry={lights} material={getEdgeMaterial("#ffb86b", 1.6)} />
    </group>
  );
};

const Water = () => {
  const material = useMemo(() => createWaterMaterial(), []);
  const foam = useMemo(() => foamGeometry(), []);

  useFrame((state) => {
    uniforms.uTime.value = state.clock.elapsedTime;
  });

  return (
    <>
      <mesh rotation-x={-Math.PI / 2} position={[0, WATER_LEVEL, 0]} material={material} renderOrder={1}>
        <planeGeometry args={[WATER_SIZE, WATER_SIZE, 96, 96]} />
      </mesh>
      <lineSegments geometry={foam} material={getEdgeMaterial("#7df9ff", 1.4)} />
      <Pier />
    </>
  );
};

export default Water;
