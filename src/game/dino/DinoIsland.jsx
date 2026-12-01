import { useLayoutEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { Sparkles } from "@react-three/drei";
import { CuboidCollider, CylinderCollider, RigidBody, TrimeshCollider } from "@react-three/rapier";
import {
  AdditiveBlending,
  BufferGeometry,
  CircleGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DodecahedronGeometry,
  DoubleSide,
  Float32BufferAttribute,
  LatheGeometry,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Object3D,
  SphereGeometry,
  TorusGeometry,
  Vector2,
} from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { groups } from "../config/collisionGroups";
import {
  ANKYS,
  DINO_BEACH,
  DINO_CENTER,
  DINO_PORTAL,
  DINO_MAX_RADIUS,
  DINO_PORTAL_YAW,
  DINO_RAVINE_HALF,
  DINO_SEA_OUTER,
  distToRavine,
  MEADOW,
  dinoContent,
  dinoFloor,
  dinoGround,
  dinoPolarPoint,
  dinoRadius,
  LOW_QUALITY_DINOS,
  NEST,
  RAPTORS,
  SPUR,
  TRAIL,
  TRAIL_HALF,
  TREXES,
  TRIKES,
  VOLCANO,
} from "../config/dinoIsland";
import { ARCH_INNER, PIECE_IDS } from "../config/quest";
import { WATER_LEVEL } from "../config/islandShape";
import { crashAt, useGameStore } from "../store/useGameStore";
import { getGroundTexture, getSeaFloorMaterial, setWorldUV } from "../world/groundTextures";
import { getGlowTexture, getNeonMaterial, neon } from "../world/materials";
import { getWaterMaterial } from "../world/waterMaterial";
import { PortalArch } from "../quest/Portal";
import { useTreeFall } from "../world/props/useTreeFall";
import { withBakedShade, withGroundAO } from "../world/bakedShade";
import { getDinoShade } from "./dinoShade";
import { crossReturnPortal } from "../quest/questLogic";
import Ankylosaurus from "./Ankylosaurus";
import DinoSea from "./DinoSea";
import Kraken from "./Kraken";
import Pteranodons from "./Pteranodons";
import Raptor from "./Raptor";
import TRex from "./TRex";
import Triceratops from "./Triceratops";

// Isla de los dinosaurios: terreno con colinas, playa y fondo marino, sendero,
// mar, volcán humeante, jungla prehistórica, nido de raptores, el portal de
// vuelta y los dinosaurios. La forma y el contenido vienen de config/dinoIsland.js.

// TriMeshFlags.FIX_INTERNAL_EDGES de rapier (como en world/Ground.jsx)
const FIX_INTERNAL_EDGES = 144;
const SEGMENTS = 260;
const SEA_OUTER = DINO_SEA_OUTER; // el fondo sigue más allá del límite del coche

const { conifers, cycads, boulders, nestRocks, ferns } = dinoContent;
const groundY = (x, z) => dinoGround(x, z) ?? 0;

// --- Mallas polares del terreno: anillos (radio relativo) x ángulos ---------
// radiusAt(a, k) da el radio del anillo k (0..1) en el ángulo a
const polarGrid = (rings, radiusAt, heightAt) => {
  const pos = [];
  const idx = [];
  for (let i = 0; i <= rings; i++) {
    const k = i / rings;
    for (let j = 0; j < SEGMENTS; j++) {
      const a = (j / SEGMENTS) * Math.PI * 2;
      const [x, z] = dinoPolarPoint(a, radiusAt(a, k));
      pos.push(x, heightAt(x, z), z);
    }
  }
  for (let i = 0; i < rings; i++) {
    for (let j = 0; j < SEGMENTS; j++) {
      const a = i * SEGMENTS + j;
      const b = i * SEGMENTS + ((j + 1) % SEGMENTS);
      const c = a + SEGMENTS;
      const d = b + SEGMENTS;
      idx.push(a, b, c, b, d, c);
    }
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  // Las normales deben mirar hacia arriba: si no, se invierten los triángulos
  const n = g.attributes.normal;
  let up = 0;
  for (let i = 0; i < n.count; i++) up += n.getY(i);
  if (up < 0) {
    const flipped = [];
    for (let i = 0; i < idx.length; i += 3) flipped.push(idx[i], idx[i + 2], idx[i + 1]);
    g.setIndex(flipped);
    g.computeVertexNormals();
  }
  return g;
};

// Color por vértice de la hierba (se calcula una vez): manchas grandes de luz,
// claros en el prado, cumbres algo más cálidas y hondonadas y orilla más frescas
const paintMeadow = (g) => {
  const pos = g.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const broad = Math.sin(x * 0.045 + z * 0.02) * Math.cos(z * 0.05 - x * 0.015);
    const meadow = Math.max(0, 1 - Math.hypot(x - MEADOW.center[0], z - MEADOW.center[1]) / (MEADOW.radius * 1.3));
    const volcano = Math.max(0, 1 - Math.hypot(x - VOLCANO.center[0], z - VOLCANO.center[1]) / (VOLCANO.radius * 1.6));
    const a = Math.atan2(z - DINO_CENTER[1], x - DINO_CENTER[0]);
    const shore = Math.max(0, Math.hypot(x - DINO_CENTER[0], z - DINO_CENTER[1]) / dinoRadius(a) - 0.85) / 0.15;
    // Barrancos: el cauce y las paredes más oscuros, las crestas algo más claras
    const rv = distToRavine(x, z);
    const bed = 1 - Math.min(1, Math.max(0, (rv - DINO_RAVINE_HALF * 0.4) / (DINO_RAVINE_HALF * 0.9)));
    const light =
      1 + broad * 0.07 + meadow * 0.1 - volcano * 0.08 + Math.min(1, Math.max(-1, (y - 1) / 4)) * 0.08 - bed * 0.2;
    colors[i * 3] = light * (1 + meadow * 0.04 + volcano * 0.05 + shore * 0.06);
    colors[i * 3 + 1] = light;
    colors[i * 3 + 2] = light * (1 - meadow * 0.04 - shore * 0.02);
  }
  g.setAttribute("color", new Float32BufferAttribute(colors, 3));
  return g;
};

const createTerrain = () => {
  const land = paintMeadow(setWorldUV(polarGrid(64, (a, k) => k * dinoRadius(a), groundY), 12));
  const beach = setWorldUV(polarGrid(8, (a, k) => dinoRadius(a) + k * DINO_BEACH, dinoFloor), 12);
  const seabed = setWorldUV(polarGrid(40, (a, k) => dinoRadius(a) + DINO_BEACH + k * SEA_OUTER, dinoFloor), 12);
  return { land, beach, seabed };
};

// Cinta del sendero sobre el suelo
const createTrail = (points, closed) => {
  const pos = [];
  const idx = [];
  const n = points.length;
  for (let i = 0; i < n; i++) {
    const prev = points[closed ? (i - 1 + n) % n : Math.max(0, i - 1)];
    const next = points[closed ? (i + 1) % n : Math.min(n - 1, i + 1)];
    let dx = next[0] - prev[0];
    let dz = next[1] - prev[1];
    const len = Math.hypot(dx, dz) || 1;
    dx /= len;
    dz /= len;
    const [x, z] = points[i];
    [-1, 1].forEach((side) => {
      const px = x - dz * TRAIL_HALF * side;
      const pz = z + dx * TRAIL_HALF * side;
      pos.push(px, groundY(px, pz) + 0.05, pz);
    });
  }
  const count = closed ? n : n - 1;
  for (let i = 0; i < count; i++) {
    const a = i * 2;
    const b = ((i + 1) % n) * 2;
    idx.push(a, a + 1, b, a + 1, b + 1, b);
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return setWorldUV(g, 6);
};

const texturedMaterial = (name, color, glow = 0.08, extra = {}) => {
  const map = getGroundTexture(name);
  return new MeshStandardMaterial({ map, color, emissiveMap: map, emissive: color, emissiveIntensity: glow, roughness: 1, ...extra });
};

const Terrain = () => {
  const terrain = useMemo(() => createTerrain(), []);
  const trail = useMemo(() => [createTrail(TRAIL, true), createTrail(SPUR, false)], []);
  const materials = useMemo(
    () => ({
      grass: withBakedShade(texturedMaterial("meadow", "#eef4e2", 0.06, { vertexColors: true }), getDinoShade()),
      sand: withBakedShade(texturedMaterial("sand", "#e8cf9e", 0.08, { side: DoubleSide }), getDinoShade()),
      trail: withBakedShade(
        texturedMaterial("sand", "#8f7a62", 0.04, { polygonOffset: true, polygonOffsetFactor: -2 }),
        getDinoShade()
      ),
    }),
    []
  );
  const collider = useMemo(() => {
    const vertices = [];
    const indices = [];
    [terrain.land, terrain.beach, terrain.seabed].forEach((g) => {
      const offset = vertices.length / 3;
      vertices.push(...g.attributes.position.array);
      g.index.array.forEach((i) => indices.push(i + offset));
    });
    return [new Float32Array(vertices), new Uint32Array(indices), FIX_INTERNAL_EDGES];
  }, [terrain]);
  const waterSize = (DINO_MAX_RADIUS + SEA_OUTER) * 2 + 60;

  return (
    <>
      <RigidBody type="fixed" colliders={false}>
        <TrimeshCollider args={collider} collisionGroups={groups.ground} friction={0.9} />
      </RigidBody>
      <mesh receiveShadow geometry={terrain.land} material={materials.grass} />
      <mesh receiveShadow geometry={terrain.beach} material={materials.sand} />
      <mesh geometry={terrain.seabed} material={getSeaFloorMaterial()} />
      {trail.map((g, i) => (
        <mesh key={i} receiveShadow geometry={g} material={materials.trail} />
      ))}
      <mesh rotation-x={-Math.PI / 2} position={[DINO_CENTER[0], WATER_LEVEL, DINO_CENTER[1]]} material={getWaterMaterial()} renderOrder={1}>
        <planeGeometry args={[waterSize, waterSize, 64, 64]} />
      </mesh>
    </>
  );
};

// --- Volcán: cono de roca con cráter de lava, coladas y humo ----------------
const mulberry32 = (seed) => () => {
  let t = (seed += 0x6d2b79f5);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

const createVolcano = () => {
  const { radius, height, crater } = VOLCANO;
  const profile = [];
  const steps = 14;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    profile.push(new Vector2(crater + (radius - crater) * Math.pow(1 - t, 1.6), -0.6 + (height + 0.6) * t));
  }
  // Borde y paredes del cráter
  profile.push(new Vector2(crater - 0.8, height + 0.2));
  profile.push(new Vector2(crater - 1.6, height - 1.6));
  profile.push(new Vector2(0.01, height - 1.6));
  const g = new LatheGeometry(profile, 36);
  const rand = mulberry32(17);
  const pos = g.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    if (y > height - 2.5 || y < 0) continue; // el borde y el fondo del cráter quedan lisos (bajo la lava)
    const k = 1 + (rand() - 0.5) * 0.08;
    pos.setX(i, pos.getX(i) * k);
    pos.setZ(i, pos.getZ(i) * k);
    pos.setY(i, y + (rand() - 0.5) * 0.5);
  }
  g.computeVertexNormals();
  return g;
};

// Coladas de lava: cintas que bajan por la ladera
const createLavaFlows = () => {
  const { radius, height, crater } = VOLCANO;
  const parts = [];
  [0.4, 1.9, 3.3, 4.6].forEach((a, f) => {
    const pos = [];
    const steps = 10;
    const reach = 0.55 + (f % 2) * 0.2;
    for (let i = 0; i <= steps; i++) {
      const t = (i / steps) * reach;
      const r = crater + (radius - crater) * (1 - Math.pow(1 - t, 1 / 1.6)) + 0.12;
      const y = -0.6 + (height + 0.6) * (1 - t) + 0.08;
      const w = 0.9 - t * 0.6;
      const wobble = Math.sin(i * 1.3 + f) * 0.06;
      const ax = a + wobble;
      [-1, 1].forEach((side) => {
        const da = (w / Math.max(r, 1)) * side;
        pos.push(Math.cos(ax + da) * r, y, Math.sin(ax + da) * r);
      });
    }
    const idx = [];
    for (let i = 0; i < steps; i++) {
      const p = i * 2;
      idx.push(p, p + 2, p + 1, p + 1, p + 2, p + 3);
    }
    const g = new BufferGeometry();
    g.setAttribute("position", new Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    parts.push(g);
  });
  return mergeGeometries(parts);
};

const VOLCANO_GEOMETRY = createVolcano();
const LAVA_FLOWS = createLavaFlows();
const CRATER = new CircleGeometry(VOLCANO.crater - 1.5, 24);
CRATER.rotateX(-Math.PI / 2);
const PUFF = new SphereGeometry(1, 10, 8);
// Oclusión de contacto en la base (world/bakedShade.js)
const ROCK_MATERIAL = withGroundAO(new MeshStandardMaterial({ color: "#4b3a33", roughness: 0.95, flatShading: true }), {
  base: -0.6,
  height: 4,
  min: 0.55,
});
const LAVA_FLOW_MATERIAL = new MeshBasicMaterial({ color: neon("#ff6a1a", 1.6), toneMapped: false, side: DoubleSide });
const PUFFS = 14;

const Volcano = () => {
  const smoke = useRef(null);
  const glow = useRef(null);
  const lowQuality = useGameStore((s) => s.lowQuality);
  const count = lowQuality ? 7 : PUFFS;
  const smokeMaterial = useMemo(
    () => new MeshStandardMaterial({ color: "#6e625c", roughness: 1, transparent: true, opacity: 0.55, depthWrite: false }),
    []
  );
  const glowMaterial = useMemo(
    () =>
      new MeshBasicMaterial({
        map: getGlowTexture(),
        color: neon("#ff7a2a", 1.4),
        transparent: true,
        blending: AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      }),
    []
  );
  const dummy = useMemo(() => new Object3D(), []);
  const [cx, cz] = VOLCANO.center;

  useFrame((state) => {
    const t = state.clock.elapsedTime;
    const mesh = smoke.current;
    if (mesh && useGameStore.getState().area === "dino") {
      for (let i = 0; i < count; i++) {
        const k = (t * 0.07 + i / count) % 1;
        const size = (0.8 + k * 3.2) * Math.sin(Math.PI * Math.min(1, k * 1.15));
        dummy.position.set(cx + k * 9 + Math.sin(i * 2.3 + t * 0.4) * 1.2, VOLCANO.height + 0.5 + k * 16, cz - k * 6 + Math.cos(i * 1.7) * 1.2);
        dummy.scale.setScalar(Math.max(0.01, size));
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
      }
      mesh.instanceMatrix.needsUpdate = true;
    }
    if (glow.current) glow.current.material.opacity = 0.75 + Math.sin(t * 2.2) * 0.15;
  });

  return (
    <group>
      <group position={[cx, 0, cz]}>
        <mesh geometry={VOLCANO_GEOMETRY} material={ROCK_MATERIAL} />
        <mesh geometry={LAVA_FLOWS} material={LAVA_FLOW_MATERIAL} />
        <mesh geometry={CRATER} material={getNeonMaterial("#ff5a14", 2.2)} position={[0, VOLCANO.height - 1.5, 0]} />
        <mesh ref={glow} material={glowMaterial} position={[0, VOLCANO.height + 0.6, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[16, 16]} />
        </mesh>
      </group>
      <RigidBody type="fixed" colliders={false}>
        <CylinderCollider args={[3, VOLCANO.radius - 1.5]} position={[cx, 1.5, cz]} collisionGroups={groups.building} />
      </RigidBody>
      <instancedMesh ref={smoke} args={[PUFF, smokeMaterial, count]} frustumCulled={false} />
    </group>
  );
};

// --- Vegetación prehistórica --------------------------------------------------
const sway = { uTime: { value: 0 } };
const withSway = (material, strength) => {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = sway.uTime;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nuniform float uTime;")
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
        float phase = instanceMatrix[3].x * 0.3 + instanceMatrix[3].z * 0.2;
        float lift = max(position.y, 0.0);
        transformed.x += sin(uTime * 1.3 + phase) * ${strength.toFixed(3)} * lift;
        transformed.z += cos(uTime * 1.1 + phase) * ${(strength * 0.6).toFixed(3)} * lift;`
      );
  };
  return material;
};

// Conífera: tronco y tres conos de copa (altura 1 en el tronco, se escala)
const CONIFER_TRUNK = new CylinderGeometry(0.12, 0.22, 1, 7);
CONIFER_TRUNK.translate(0, 0.5, 0);
const CONIFER_CANOPY = mergeGeometries(
  [
    [1.0, 1.6, 0],
    [0.78, 1.4, 0.9],
    [0.55, 1.2, 1.7],
  ].map(([r, h, y]) => {
    const g = new ConeGeometry(r, h, 8);
    g.translate(0, y + h / 2, 0);
    return g;
  })
);
// Cícada: tronco grueso y corona de hojas (como las palmeras de la isla)
const CYCAD_TRUNK = new CylinderGeometry(0.28, 0.36, 1, 8);
CYCAD_TRUNK.translate(0, 0.5, 0);
const createFronds = (leaves, length, rise, droop, width) => {
  const pos = [];
  const uv = [];
  for (let i = 0; i < leaves; i++) {
    const a = (i / leaves) * Math.PI * 2;
    const dx = Math.cos(a);
    const dz = Math.sin(a);
    const sx = -dz;
    const sz = dx;
    const p = (r, y, w) => [dx * r + sx * w, y, dz * r + sz * w];
    const base = p(0, 0, 0);
    const midL = p(length * 0.48, rise, width);
    const midR = p(length * 0.48, rise, -width);
    const tip = p(length, droop, 0);
    pos.push(...base, ...midL, ...midR, ...midR, ...midL, ...tip);
    uv.push(0.5, 0, 0, 0.5, 1, 0.5, 1, 0.5, 0, 0.5, 0.5, 1);
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  return g;
};
const CYCAD_FRONDS = createFronds(9, 2.2, 0.55, -0.35, 0.32);
const FERN = createFronds(7, 1.2, 0.5, 0.05, 0.22);

const BARK = getGroundTexture("bark", [1, 3]);
const TRUNK_MATERIAL = withGroundAO(new MeshStandardMaterial({ map: BARK, color: "#8a6a55", roughness: 0.9 }), { height: 1.5, min: 0.45 });

const Plants = () => {
  const coniferTrunks = useRef(null);
  const coniferCanopies = useRef(null);
  const cycadTrunks = useRef(null);
  const cycadFronds = useRef(null);
  const fernMesh = useRef(null);
  // Con turbo se tumban; si no, a alta velocidad el coche sale despedido (crashAt)
  const hitConifer = useTreeFall([coniferTrunks, coniferCanopies]);
  const hitCycad = useTreeFall([cycadTrunks, cycadFronds]);
  const lowQuality = useGameStore((s) => s.lowQuality);
  const fernList = useMemo(() => (lowQuality ? ferns.filter((_, i) => i % 2 === 0) : ferns), [lowQuality]);
  const materials = useMemo(
    () => ({
      canopy: withGroundAO(
        new MeshStandardMaterial({ map: getGroundTexture("leaves", [2, 2]), color: "#ffffff", roughness: 0.85, flatShading: true }),
        { height: 1.4, min: 0.6 }
      ),
      fronds: withSway(
        new MeshStandardMaterial({ map: getGroundTexture("leaves", [1, 1]), color: "#ffffff", roughness: 0.7, side: DoubleSide }),
        0.02
      ),
      fern: withSway(
        new MeshStandardMaterial({ map: getGroundTexture("leaves", [1, 1]), color: "#ffffff", roughness: 0.8, side: DoubleSide }),
        0.05
      ),
    }),
    []
  );

  useLayoutEffect(() => {
    const o = new Object3D();
    const color = new Color();
    conifers.forEach((t, i) => {
      const y = groundY(t.x, t.z) - 0.1;
      o.position.set(t.x, y, t.z);
      o.rotation.set(0, t.yaw, 0);
      o.scale.set(1, t.height * 0.45, 1);
      o.updateMatrix();
      coniferTrunks.current.setMatrixAt(i, o.matrix);
      o.position.set(t.x, y + t.height * 0.32, t.z);
      o.scale.set(t.size, t.height * 0.25, t.size);
      o.updateMatrix();
      coniferCanopies.current.setMatrixAt(i, o.matrix);
      coniferCanopies.current.setColorAt(i, color.set("#2f5e2c").lerp(new Color("#4f7a33"), t.tone));
    });
    cycads.forEach((c, i) => {
      const y = groundY(c.x, c.z) - 0.05;
      o.position.set(c.x, y, c.z);
      o.rotation.set(0, c.yaw, 0);
      o.scale.set(1, c.height, 1);
      o.updateMatrix();
      cycadTrunks.current.setMatrixAt(i, o.matrix);
      o.position.set(c.x, y + c.height, c.z);
      o.scale.setScalar(0.9 + c.tone * 0.4);
      o.updateMatrix();
      cycadFronds.current.setMatrixAt(i, o.matrix);
      cycadFronds.current.setColorAt(i, color.set("#4f8a2e").lerp(new Color("#8aa83a"), c.tone));
    });
    fernList.forEach((f, i) => {
      o.position.set(f.x, groundY(f.x, f.z) + 0.02, f.z);
      o.rotation.set(0, f.yaw, 0);
      o.scale.setScalar(f.size);
      o.updateMatrix();
      fernMesh.current.setMatrixAt(i, o.matrix);
      fernMesh.current.setColorAt(i, color.set("#3f7a2a").lerp(new Color("#7aa040"), f.tone));
    });
    [coniferTrunks, coniferCanopies, cycadTrunks, cycadFronds, fernMesh].forEach((m) => {
      m.current.instanceMatrix.needsUpdate = true;
      if (m.current.instanceColor) m.current.instanceColor.needsUpdate = true;
      m.current.computeBoundingSphere();
    });
  }, [fernList]);

  useFrame((state) => {
    sway.uTime.value = state.clock.elapsedTime;
  });

  return (
    <>
      <RigidBody type="fixed" colliders={false}>
        {conifers.map((t, i) => (
          <CylinderCollider
            key={`c${i}`}
            args={[t.height / 2, 0.35]}
            position={[t.x, groundY(t.x, t.z) + t.height / 2, t.z]}
            collisionGroups={groups.building}
            onCollisionEnter={(e) => hitConifer(e, i, t.x, groundY(t.x, t.z), t.z) || crashAt(t.x, t.z, e.other)}
          />
        ))}
        {cycads.map((c, i) => (
          <CylinderCollider
            key={`y${i}`}
            args={[c.height / 2 + 0.3, 0.4]}
            position={[c.x, groundY(c.x, c.z) + c.height / 2, c.z]}
            collisionGroups={groups.building}
            onCollisionEnter={(e) => hitCycad(e, i, c.x, groundY(c.x, c.z), c.z) || crashAt(c.x, c.z, e.other)}
          />
        ))}
      </RigidBody>
      <instancedMesh ref={coniferTrunks} args={[CONIFER_TRUNK, TRUNK_MATERIAL, conifers.length]} />
      <instancedMesh ref={coniferCanopies} args={[CONIFER_CANOPY, materials.canopy, conifers.length]} />
      <instancedMesh ref={cycadTrunks} args={[CYCAD_TRUNK, TRUNK_MATERIAL, cycads.length]} />
      <instancedMesh ref={cycadFronds} args={[CYCAD_FRONDS, materials.fronds, cycads.length]} />
      <instancedMesh key={fernList.length} ref={fernMesh} args={[FERN, materials.fern, fernList.length]} />
    </>
  );
};

// --- Rocas y nido de los raptores --------------------------------------------
const ROCK = new DodecahedronGeometry(1, 0);
const STONE_MATERIAL = withGroundAO(new MeshStandardMaterial({ color: "#7a6e64", roughness: 0.95, flatShading: true }), {
  base: -0.9,
  height: 1.4,
  min: 0.5,
});
const NEST_RING = new TorusGeometry(2.2, 0.55, 6, 18);
NEST_RING.rotateX(-Math.PI / 2);
const NEST_MATERIAL = new MeshStandardMaterial({ color: "#6b4a2e", roughness: 1, flatShading: true });
const EGG = new SphereGeometry(0.32, 10, 8);
const EGG_MATERIAL = new MeshStandardMaterial({ color: "#efe3c4", roughness: 0.6 });
const EGGS = [0, 1, 2, 3, 4].map((i) => {
  const a = (i / 5) * Math.PI * 2;
  return [Math.cos(a) * 0.75, Math.sin(a) * 0.75];
});

const Rocks = () => {
  const mesh = useRef(null);
  const list = useMemo(
    () => [
      ...boulders.map((b) => ({ ...b, y: groundY(b.x, b.z) + b.size * 0.3, sy: 0.8 })),
      ...nestRocks.map((r) => ({ ...r, y: groundY(r.x, r.z) + r.size * 0.2, sy: 0.7 })),
    ],
    []
  );
  useLayoutEffect(() => {
    const o = new Object3D();
    list.forEach((r, i) => {
      o.position.set(r.x, r.y, r.z);
      o.rotation.set(0.2, r.yaw, 0.1);
      o.scale.set(r.size * 1.25, r.size * r.sy, r.size);
      o.updateMatrix();
      mesh.current.setMatrixAt(i, o.matrix);
    });
    mesh.current.instanceMatrix.needsUpdate = true;
    mesh.current.computeBoundingSphere();
  }, [list]);
  const [nx, nz] = NEST.center;
  const nestY = groundY(nx, nz);
  return (
    <>
      <RigidBody type="fixed" colliders={false}>
        {boulders.map((b, i) => (
          <CylinderCollider
            key={i}
            args={[b.size * 0.6, b.size * 1.05]}
            position={[b.x, groundY(b.x, b.z) + b.size * 0.4, b.z]}
            collisionGroups={groups.building}
          />
        ))}
      </RigidBody>
      <instancedMesh ref={mesh} args={[ROCK, STONE_MATERIAL, list.length]} />
      <group position={[nx, nestY, nz]}>
        <mesh geometry={NEST_RING} material={NEST_MATERIAL} position={[0, 0.2, 0]} scale={[1, 0.6, 1]} />
        {EGGS.map(([x, z], i) => (
          <mesh key={i} geometry={EGG} material={EGG_MATERIAL} position={[x, 0.32, z]} scale={[1, 1.3, 1]} rotation={[0.3 * x, 0, 0.3 * z]} />
        ))}
      </group>
    </>
  );
};

// --- Portal de vuelta -------------------------------------------------------
const ReturnPortal = () => (
  <group position={[DINO_PORTAL[0], groundY(DINO_PORTAL[0], DINO_PORTAL[1]), DINO_PORTAL[1]]} rotation={[0, DINO_PORTAL_YAW, 0]}>
    <PortalArch portal="on" ringsDone={5} pieces={PIECE_IDS} />
    <RigidBody type="fixed" colliders={false}>
      <CuboidCollider
        sensor
        args={[ARCH_INNER - 0.9, 1.3, 0.25]}
        position={[0, 1.3, 0]}
        collisionGroups={groups.sensor}
        onIntersectionEnter={({ other }) => crossReturnPortal(other)}
      />
    </RigidBody>
  </group>
);

const DinoIsland = () => {
  const visible = useGameStore((s) => s.area === "dino");
  const lowQuality = useGameStore((s) => s.lowQuality);
  return (
    <group visible={visible}>
      <Terrain />
      <Volcano />
      <Plants />
      <Rocks />
      <ReturnPortal />
      {TREXES.map((d) => (
        <TRex key={d.id} data={d} />
      ))}
      {(lowQuality ? TRIKES.slice(0, LOW_QUALITY_DINOS.trikes) : TRIKES).map((d) => (
        <Triceratops key={d.id} data={d} />
      ))}
      {(lowQuality ? RAPTORS.slice(0, LOW_QUALITY_DINOS.raptors) : RAPTORS).map((d) => (
        <Raptor key={d.id} data={d} />
      ))}
      {(lowQuality ? ANKYS.slice(0, LOW_QUALITY_DINOS.ankys) : ANKYS).map((d) => (
        <Ankylosaurus key={d.id} data={d} />
      ))}
      <Pteranodons />
      <DinoSea />
      <Kraken />
      {/* Polen dorado en el aire (en lugar del brillo neón de la isla) */}
      <Sparkles count={lowQuality ? 60 : 160} scale={[DINO_MAX_RADIUS * 2, 10, DINO_MAX_RADIUS * 2]} position={[DINO_CENTER[0], 5, DINO_CENTER[1]]} size={6} speed={0.2} opacity={0.6} color="#ffd38a" />
    </group>
  );
};

export default DinoIsland;
