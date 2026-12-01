import { useLayoutEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import {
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
import { MAP_HALF } from "../config/cityLayout";
import { MOAT_FLOOR, MOAT_INNER, MOAT_OUTER, SEABED_DEPTH, SKILLS_CENTER } from "../config/islandShape";
import { sea } from "../config/seaLayout";
import { useGameStore } from "../store/useGameStore";
import { withGroundAO } from "./bakedShade";
import { getSeaFloorMaterial, setWorldUV } from "./groundTextures";
import { createSeaweedGeometry, withSideSway } from "./seaweed";

const FLOOR_SIZE = MAP_HALF * 2 + 360;
const sway = { uTime: { value: 0 } };


// Coral ramificado: un tronco que se abre en ramas y sub-ramas
const createBranchCoral = () => {
  const parts = [];
  const branch = (x, y, z, len, radius, tiltX, tiltZ, depth) => {
    const g = new CylinderGeometry(radius * 0.6, radius, len, 5);
    g.translate(0, len / 2, 0);
    g.rotateX(tiltX);
    g.rotateZ(tiltZ);
    g.translate(x, y, z);
    parts.push(g);
    if (depth === 0) return;
    // Punta de la rama: tras inclinarla, el extremo superior queda desplazado
    const tipX = x - Math.sin(tiltZ) * Math.cos(tiltX) * len;
    const tipY = y + Math.cos(tiltX) * Math.cos(tiltZ) * len;
    const tipZ = z + Math.sin(tiltX) * len;
    [-1, 1].forEach((side, k) =>
      branch(tipX, tipY, tipZ, len * 0.7, radius * 0.65, tiltX + side * 0.35, tiltZ - side * 0.5 + k * 0.1, depth - 1)
    );
  };
  branch(0, 0, 0, 0.6, 0.12, 0, 0, 2);
  branch(0.1, 0, 0.05, 0.5, 0.1, 0.5, 0.6, 1);
  branch(-0.1, 0, -0.05, 0.45, 0.1, -0.5, -0.5, 1);
  return mergeGeometries(parts);
};

// Coral cerebro: media esfera aplanada
const createDomeCoral = () => {
  const g = new SphereGeometry(0.6, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2);
  g.scale(1, 0.6, 1);
  return g;
};

// Alga: varias cintas verticales con muchos tramos (para que el balanceo se curve)
const createKelp = () => {
  const blades = [0, 1, 2].map((i) => {
    const g = new PlaneGeometry(0.28, 1, 1, 8);
    g.translate(0, 0.5, 0);
    g.rotateY((i / 3) * Math.PI);
    g.translate(Math.cos(i * 2.1) * 0.12, 0, Math.sin(i * 2.1) * 0.12);
    return g;
  });
  return mergeGeometries(blades);
};

const ROCK_GEOMETRY = new DodecahedronGeometry(1, 0);
const BRANCH_GEOMETRY = createBranchCoral();
const DOME_GEOMETRY = createDomeCoral();
const KELP_GEOMETRY = createKelp();
const SEAWEED_GEOMETRY = createSeaweedGeometry();

const ROCK_MATERIAL = withGroundAO(
  new MeshStandardMaterial({
    color: "#2c3a52",
    roughness: 0.95,
    metalness: 0.05,
    emissive: "#0e1a2e",
    flatShading: true,
  }),
  { base: -0.8, height: 1.2, min: 0.5 }
);
// Corales neón: el color de cada instancia brilla con el bloom
const CORAL_MATERIAL = new MeshBasicMaterial({ color: "#ffffff", toneMapped: false });
const KELP_MATERIAL = withSideSway(
  new MeshStandardMaterial({
    color: "#2fbf7a",
    emissive: "#1fcf8a",
    emissiveIntensity: 0.9,
    roughness: 0.7,
    side: DoubleSide,
    forceSinglePass: true,
  }),
  { uTime: sway.uTime, amount: 0.28, speed: 1.1 }
);
// Matas cerca de la orilla: verde vivo con algo de brillo para la noche
const SEAWEED_MATERIAL = withSideSway(
  new MeshStandardMaterial({
    color: "#5cf0a0",
    emissive: "#1fc47c",
    emissiveIntensity: 0.7,
    roughness: 0.75,
    vertexColors: true,
    side: DoubleSide,
    forceSinglePass: true,
  }),
  { uTime: sway.uTime, amount: 0.32, speed: 1.3 }
);

const dummy = new Object3D();
const tint = new Color();

const useInstances = (ref, items, place) =>
  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    items.forEach((item, i) => {
      place(item, dummy);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      if (item.color) mesh.setColorAt(i, tint.set(item.color).multiplyScalar(1.3));
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [ref, items, place]);

const placeRock = (r, o) => {
  o.position.set(r.x, r.y - r.size * 0.35, r.z);
  o.rotation.set(r.tilt, r.yaw, r.tilt * 0.5);
  o.scale.set(r.size * 1.2, r.size * 0.7, r.size);
};
const placeCoral = (c, o) => {
  o.position.set(c.x, c.y - 0.05, c.z);
  o.rotation.set(0, c.yaw, 0);
  o.scale.setScalar(c.size * (c.kind === "branch" ? 1.6 : 1));
};
// El kelp gira poco (0 o π) para que su balanceo siga el eje de la pantalla
const placeKelp = (k, o) => {
  o.position.set(k.x, k.y, k.z);
  o.rotation.set(0, k.yaw > Math.PI ? Math.PI : 0, 0);
  o.scale.set(1, k.height, 1);
};
const placeSeaweed = (s, o) => {
  o.position.set(s.x, s.y - 0.05, s.z);
  o.rotation.set(0, s.flip ? Math.PI : 0, 0);
  o.scale.set(s.width, s.height, s.width);
};

// Fondo marino: arena azulada más allá de la playa, fondo del foso, rocas,
// corales neón y algas que se mecen con la corriente
const SeaFloor = () => {
  const lowQuality = useGameStore((s) => s.lowQuality);
  const rocks = useRef(null);
  const branches = useRef(null);
  const domes = useRef(null);
  const kelp = useRef(null);
  const seaweed = useRef(null);
  const items = useMemo(() => {
    const keep = (list) => (lowQuality ? list.filter((_, i) => i % 2 === 0) : list);
    return {
      rocks: keep(sea.rocks),
      branches: keep(sea.corals.filter((c) => c.kind === "branch")),
      domes: keep(sea.corals.filter((c) => c.kind === "dome")),
      kelp: keep(sea.kelp),
      seaweed: keep(sea.seaweed),
    };
  }, [lowQuality]);
  const floor = useMemo(() => {
    const plane = new PlaneGeometry(FLOOR_SIZE, FLOOR_SIZE);
    plane.rotateX(-Math.PI / 2);
    plane.translate(0, -SEABED_DEPTH - 0.02, 0);
    const moat = new RingGeometry(MOAT_INNER, MOAT_OUTER, 72);
    moat.rotateX(-Math.PI / 2);
    moat.translate(SKILLS_CENTER[0], MOAT_FLOOR, SKILLS_CENTER[1]);
    return { plane: setWorldUV(plane, 12), moat: setWorldUV(moat, 12) };
  }, []);

  useInstances(rocks, items.rocks, placeRock);
  useInstances(branches, items.branches, placeCoral);
  useInstances(domes, items.domes, placeCoral);
  useInstances(kelp, items.kelp, placeKelp);
  useInstances(seaweed, items.seaweed, placeSeaweed);

  useFrame((state) => {
    sway.uTime.value = state.clock.elapsedTime;
  });

  return (
    <>
      <mesh geometry={floor.plane} material={getSeaFloorMaterial()} />
      <mesh geometry={floor.moat} material={getSeaFloorMaterial()} />
      <instancedMesh
        key={`r${items.rocks.length}`}
        ref={rocks}
        args={[ROCK_GEOMETRY, ROCK_MATERIAL, items.rocks.length]}
      />
      <instancedMesh
        key={`b${items.branches.length}`}
        ref={branches}
        args={[BRANCH_GEOMETRY, CORAL_MATERIAL, items.branches.length]}
      />
      <instancedMesh
        key={`d${items.domes.length}`}
        ref={domes}
        args={[DOME_GEOMETRY, CORAL_MATERIAL, items.domes.length]}
      />
      <instancedMesh
        key={`k${items.kelp.length}`}
        ref={kelp}
        args={[KELP_GEOMETRY, KELP_MATERIAL, items.kelp.length]}
        frustumCulled={false}
      />
      <instancedMesh
        key={`w${items.seaweed.length}`}
        ref={seaweed}
        args={[SEAWEED_GEOMETRY, SEAWEED_MATERIAL, items.seaweed.length]}
        frustumCulled={false}
      />
    </>
  );
};

export default SeaFloor;
