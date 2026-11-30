import { useLayoutEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { CuboidCollider, RigidBody } from "@react-three/rapier";
import {
  AdditiveBlending,
  BoxGeometry,
  CircleGeometry,
  Color,
  CylinderGeometry,
  DodecahedronGeometry,
  DoubleSide,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Object3D,
  PlaneGeometry,
  RingGeometry,
  SphereGeometry,
} from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { city } from "../config/cityLayout";
import { groups } from "../config/collisionGroups";
import {
  MICRO_BEACH,
  MICRO_CENTER,
  microRadius,
  PIER_DIR,
  PLATEAU_CENTER,
  PLATEAU_H,
  PLATEAU_R,
  RAMP_HALF,
  RAMP_LEN,
  WATER_LEVEL,
} from "../config/islandShape";
import { ARCH_CENTER_Y, ARCH_INNER, PORTAL_POS, PORTAL_YAW } from "../config/quest";
import { useGameStore } from "../store/useGameStore";
import { getGroundTexture, setWorldUV } from "../world/groundTextures";
import { getGlowTexture, neon } from "../world/materials";
import { getStoneMaterial } from "./questMaterials";
import IslandPortal from "./Portal";
import { getBannerTexture, getFallTexture } from "./questTextures";
import TideRings from "./TideRings";

// Micro isla del portal: meseta de roca con el arco, escalera desde el muelle,
// cascada, estandartes, lianas, farolillos y el resplandor del agua al encenderse.
// El terreno (hierba, orilla y fondo) lo dibuja world/Ground.jsx.

const mulberry32 = (seed) => () => {
  let t = (seed += 0x6d2b79f5);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

// Ejes locales de la meseta: +z (`along`) hacia el muelle, +x (`across`) de lado
const FWD = [-PIER_DIR[0], -PIER_DIR[1]];
const SIDE = [FWD[1], -FWD[0]];
const LOCAL_YAW = Math.atan2(FWD[0], FWD[1]);

const STEPS = 9;
const FALL_ACROSS = -PLATEAU_R; // la cascada cae por un lado de la meseta (x local negativa)
const FALL_TILT = -0.38; // sigue la pendiente de la roca

// --- Geometrías (en coordenadas locales de la meseta)
const createPlateau = () => {
  const rand = mulberry32(5);
  const body = new CylinderGeometry(PLATEAU_R + 0.1, PLATEAU_R + 1.1, PLATEAU_H + 1.2, 22, 3);
  // Roca irregular: se desplazan los vértices de la pared hacia fuera
  const pos = body.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    if (y > (PLATEAU_H + 1.2) / 2 - 0.01) continue; // el borde de arriba queda recto
    const k = 1 + (rand() - 0.3) * 0.12;
    pos.setX(i, pos.getX(i) * k);
    pos.setZ(i, pos.getZ(i) * k);
  }
  body.translate(0, (PLATEAU_H + 1.2) / 2 - 1.2, 0);
  body.computeVertexNormals();

  // Escalones y barandas de piedra
  const steps = [];
  const noses = [];
  const run = RAMP_LEN / STEPS;
  for (let i = 0; i < STEPS; i++) {
    const top = PLATEAU_H * (1 - (i + 0.5) / STEPS);
    const g = new BoxGeometry(RAMP_HALF * 2, top + 0.6, run + 0.02);
    g.translate(0, (top - 0.6) / 2, PLATEAU_R - 0.2 + run * (i + 0.5));
    steps.push(g);
    const nose = new BoxGeometry(RAMP_HALF * 2 - 0.1, 0.05, 0.06);
    nose.translate(0, top + 0.03, PLATEAU_R - 0.2 + run * (i + 1) - 0.03);
    noses.push(nose);
  }
  [-1, 1].forEach((side) => {
    const rail = new BoxGeometry(0.45, 0.7, RAMP_LEN + 0.6);
    rail.translate(side * (RAMP_HALF + 0.22), 0, 0);
    // Inclinada como la escalera
    rail.rotateX(Math.atan2(PLATEAU_H, RAMP_LEN));
    rail.translate(0, PLATEAU_H / 2 + 0.25, PLATEAU_R + RAMP_LEN / 2 - 0.2);
    steps.push(rail);
  });
  return { body, steps: mergeGeometries(steps.map((g) => g.toNonIndexed())), noses: mergeGeometries(noses) };
};

const PLATEAU = createPlateau();
const PLATEAU_TOP = setWorldUV(
  (() => {
    const g = new CircleGeometry(PLATEAU_R + 0.05, 40);
    g.rotateX(-Math.PI / 2);
    g.translate(PLATEAU_CENTER[0], 0, PLATEAU_CENTER[1]);
    return g;
  })(),
  7
);
const ROCK = new DodecahedronGeometry(1, 0);
const FALL = new PlaneGeometry(1.8, PLATEAU_H + 0.2, 1, 6);
const POOL = new CircleGeometry(1.3, 24);
const POOL_FOAM = new RingGeometry(1.15, 1.45, 24);
const POLE = new CylinderGeometry(0.07, 0.09, 4.4, 6);
const BAR = new BoxGeometry(1.4, 0.08, 0.08);
const CLOTH = new PlaneGeometry(1.15, 2.3, 1, 10);
const VINE = new PlaneGeometry(0.14, 1, 1, 4);
const LANTERN = new SphereGeometry(0.2, 10, 8);
const LANTERN_POST = new CylinderGeometry(0.06, 0.08, 1.3, 6);
const HALO = new RingGeometry(10, 30, 64);

const sway = { uTime: { value: 0 } };
const CYAN = new Color("#3ad8ff");
const FALL_WATER = new Color("#bfe8ff");

// Tela que ondea: más cuanto más abajo (cuelga del travesaño)
const createClothMaterial = () => {
  const material = new MeshStandardMaterial({
    map: getBannerTexture(),
    roughness: 0.85,
    side: DoubleSide,
    forceSinglePass: true,
    emissive: "#1b2650",
    emissiveIntensity: 0.4,
  });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = sway.uTime;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nuniform float uTime;")
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
        float hang = 1.0 - uv.y;
        transformed.z += sin(uTime * 2.2 + position.y * 2.5 + modelMatrix[3].x) * 0.16 * hang;`
      );
  };
  return material;
};

const ROCK_MATERIAL = new MeshStandardMaterial({ color: "#4a4b5c", roughness: 0.95, flatShading: true, emissive: "#14121f" });
const VINE_MATERIAL = new MeshStandardMaterial({
  color: "#2f7d46",
  emissive: "#1f6a3a",
  emissiveIntensity: 0.6,
  side: DoubleSide,
  forceSinglePass: true,
});
const POLE_MATERIAL = new MeshStandardMaterial({ color: "#3a2a22", roughness: 0.9 });
const LANTERN_MATERIAL = new MeshBasicMaterial({ color: neon("#ffb86b", 2.4), toneMapped: false });

// Rocas sueltas en la orilla y al pie de la meseta (sin tapar el muelle ni la escalera)
const createRocks = () => {
  const rand = mulberry32(23);
  const rocks = [];
  for (let k = 0; k < 46; k++) {
    const a = rand() * Math.PI * 2;
    const shore = k < 30;
    const r = shore ? microRadius(a) + rand() * MICRO_BEACH * 0.7 : PLATEAU_R + 0.6 + rand() * 1.4;
    const cx = shore ? MICRO_CENTER[0] : PLATEAU_CENTER[0];
    const cz = shore ? MICRO_CENTER[1] : PLATEAU_CENTER[1];
    const x = cx + Math.cos(a) * r;
    const z = cz + Math.sin(a) * r;
    // Fuera del pasillo del muelle y la escalera
    const dx = x - PLATEAU_CENTER[0];
    const dz = z - PLATEAU_CENTER[1];
    const along = dx * FWD[0] + dz * FWD[1];
    const across = dx * SIDE[0] + dz * SIDE[1];
    if (along > 0 && Math.abs(across) < RAMP_HALF + 1.6) continue;
    if (across < FALL_ACROSS + 1 && across > FALL_ACROSS - 4 && Math.abs(along) < 2.5) continue; // cascada
    const size = shore ? 0.5 + rand() * 0.9 : 0.6 + rand() * 0.8;
    rocks.push({ x, z, y: shore ? -0.4 - rand() * 0.4 : 0, size, yaw: rand() * 6.28, tilt: (rand() - 0.5) * 0.6 });
  }
  return rocks;
};
const ROCKS = createRocks();

const Rocks = () => {
  const mesh = useRef(null);
  useLayoutEffect(() => {
    const o = new Object3D();
    ROCKS.forEach((r, i) => {
      o.position.set(r.x, r.y, r.z);
      o.rotation.set(r.tilt, r.yaw, r.tilt * 0.6);
      o.scale.set(r.size * 1.2, r.size * 0.8, r.size);
      o.updateMatrix();
      mesh.current.setMatrixAt(i, o.matrix);
    });
    mesh.current.instanceMatrix.needsUpdate = true;
    mesh.current.computeBoundingSphere();
  }, []);
  return <instancedMesh ref={mesh} args={[ROCK, ROCK_MATERIAL, ROCKS.length]} />;
};

// Pared de la meseta: el coche solo sube por la escalera
const PlateauWalls = () => {
  const segments = useMemo(() => {
    const list = [];
    const count = 20;
    for (let k = 0; k < count; k++) {
      const a = (k / count) * Math.PI * 2;
      const along = Math.cos(a) * (PLATEAU_R + 0.15);
      const across = Math.sin(a) * (PLATEAU_R + 0.15);
      if (along > 0 && Math.abs(across) < RAMP_HALF + 0.6) continue; // boca de la escalera
      list.push({ along, across, yaw: a });
    }
    return list;
  }, []);
  const half = ((Math.PI * 2 * (PLATEAU_R + 0.15)) / 20) * 0.55;
  return (
    <RigidBody type="fixed" colliders={false} position={[PLATEAU_CENTER[0], 0, PLATEAU_CENTER[1]]} rotation={[0, LOCAL_YAW, 0]}>
      {segments.map((s, i) => (
        <CuboidCollider
          key={i}
          args={[half, (PLATEAU_H + 1) / 2, 0.3]}
          position={[s.across, (PLATEAU_H - 1.3) / 2, s.along]}
          rotation={[0, s.yaw, 0]}
          collisionGroups={groups.building}
        />
      ))}
    </RigidBody>
  );
};

const Banner = ({ along, across }) => {
  const material = useMemo(() => createClothMaterial(), []);
  return (
    <group position={[across, PLATEAU_H, along]}>
      <mesh geometry={POLE} material={POLE_MATERIAL} position={[0, 2.2, 0]} />
      <mesh geometry={BAR} material={POLE_MATERIAL} position={[0, 4.2, 0]} />
      <mesh geometry={CLOTH} material={material} position={[0, 3, 0.06]} />
    </group>
  );
};

// Lianas que cuelgan del arco
const Vines = () => {
  const vines = useMemo(() => {
    const rand = mulberry32(41);
    return Array.from({ length: 14 }, () => {
      const a = Math.PI * (0.18 + rand() * 0.64);
      const r = ARCH_INNER + 0.1;
      const len = 0.8 + rand() * 1.6;
      return { x: Math.cos(a) * r, y: ARCH_CENTER_Y + Math.sin(a) * r - len / 2, z: (rand() < 0.5 ? -1 : 1) * 0.6, len };
    });
  }, []);
  return (
    <group position={PORTAL_POS} rotation={[0, PORTAL_YAW, 0]}>
      {vines.map((v, i) => (
        <mesh key={i} geometry={VINE} material={VINE_MATERIAL} position={[v.x, v.y, v.z]} scale={[1, v.len, 1]} />
      ))}
    </group>
  );
};

// Brillos que dependen del estado del portal: bordes de la escalera, cascada y agua
const PortalGlow = () => {
  const portal = useGameStore((s) => s.portal);
  const noseMaterial = useMemo(() => new MeshBasicMaterial({ color: new Color(), toneMapped: false }), []);
  const fallMaterial = useMemo(() => {
    const map = getFallTexture().clone();
    map.repeat.set(1, 2);
    return new MeshBasicMaterial({
      map,
      color: new Color("#bfe8ff"),
      transparent: true,
      opacity: 0.8,
      depthWrite: false,
      side: DoubleSide,
      forceSinglePass: true,
      toneMapped: false,
    });
  }, []);
  const haloMaterial = useMemo(
    () =>
      new MeshBasicMaterial({
        map: getGlowTexture(),
        color: neon("#2ee6ff", 1),
        transparent: true,
        opacity: 0,
        blending: AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      }),
    []
  );
  const noses = useRef(null);
  const fall = useRef(null);
  const halo = useRef(null);

  // Los materiales se animan a través de las refs de sus mallas
  useFrame((state, delta) => {
    const t = state.clock.elapsedTime;
    sway.uTime.value = t;
    const lit = portal === "on" || portal === "charged";
    noses.current?.material.color.copy(CYAN).multiplyScalar(lit ? 2.2 + Math.sin(t * 5) * 0.4 : 0.25);
    if (fall.current) {
      const m = fall.current.material;
      m.map.offset.y += Math.min(delta, 0.1) * 1.4;
      if (portal === "on") m.color.copy(CYAN).multiplyScalar(1.8);
      else m.color.copy(FALL_WATER);
    }
    if (halo.current) halo.current.material.opacity = portal === "on" ? 0.35 + Math.sin(t * 2) * 0.08 : 0;
  });

  return (
    <>
      <group position={[PLATEAU_CENTER[0], 0, PLATEAU_CENTER[1]]} rotation={[0, LOCAL_YAW, 0]}>
        <mesh ref={noses} geometry={PLATEAU.noses} material={noseMaterial} />
        <group position={[FALL_ACROSS - 0.65, PLATEAU_H / 2 - 0.05, 0]} rotation={[0, 0, FALL_TILT]}>
          <mesh ref={fall} geometry={FALL} material={fallMaterial} rotation={[0, -Math.PI / 2, 0]} />
        </group>
        <mesh geometry={POOL} material={fallMaterial} position={[FALL_ACROSS - 2.2, 0.04, 0]} rotation={[-Math.PI / 2, 0, 0]} />
        <mesh geometry={POOL_FOAM} material={fallMaterial} position={[FALL_ACROSS - 2.2, 0.06, 0]} rotation={[-Math.PI / 2, 0, 0]} />
      </group>
      <mesh
        ref={halo}
        geometry={HALO}
        material={haloMaterial}
        position={[MICRO_CENTER[0], WATER_LEVEL + 0.08, MICRO_CENTER[1]]}
        rotation={[-Math.PI / 2, 0, 0]}
      />
    </>
  );
};

// Farolillos cálidos al final del muelle y al pie de la escalera
const Lanterns = () => {
  const { pier } = city;
  const spots = useMemo(() => {
    const [dx, dz] = [Math.sin(pier.yaw), Math.cos(pier.yaw)];
    const [sx, sz] = [dz, -dx];
    const list = [];
    [pier.length - 8, pier.length - 2].forEach((s) =>
      [-1, 1].forEach((side) =>
        list.push([pier.x + dx * s + sx * side * (pier.width / 2 - 0.15), 0, pier.z + dz * s + sz * side * (pier.width / 2 - 0.15)])
      )
    );
    return list;
  }, [pier]);
  return spots.map((p, i) => (
    <group key={i} position={p}>
      <mesh geometry={LANTERN_POST} material={POLE_MATERIAL} position={[0, 0.65, 0]} />
      <mesh geometry={LANTERN} material={LANTERN_MATERIAL} position={[0, 1.35, 0]} />
    </group>
  ));
};

const MicroIsland = () => {
  const topMaterial = useMemo(() => {
    const map = getGroundTexture("grass");
    return new MeshStandardMaterial({ map, color: "#b8d8a8", emissiveMap: map, emissive: "#b8d8a8", emissiveIntensity: 0.25, roughness: 1 });
  }, []);

  return (
    <>
      <group position={[PLATEAU_CENTER[0], 0, PLATEAU_CENTER[1]]} rotation={[0, LOCAL_YAW, 0]}>
        <mesh geometry={PLATEAU.body} material={getStoneMaterial()} />
        <mesh geometry={PLATEAU.steps} material={getStoneMaterial()} />
        <Banner along={PLATEAU_R - 0.7} across={RAMP_HALF + 1.3} />
        <Banner along={PLATEAU_R - 0.7} across={-(RAMP_HALF + 1.3)} />
      </group>
      <mesh geometry={PLATEAU_TOP} material={topMaterial} position={[0, PLATEAU_H + 0.01, 0]} />
      <PlateauWalls />
      <Rocks />
      <Vines />
      <Lanterns />
      <PortalGlow />
      <IslandPortal />
      <TideRings />
    </>
  );
};

export default MicroIsland;
