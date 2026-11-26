import { useLayoutEffect, useMemo, useRef } from "react";
import { CuboidCollider, RigidBody } from "@react-three/rapier";
import { BoxGeometry, BufferGeometry, DoubleSide, Float32BufferAttribute, Object3D } from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import {
  city,
  LOT_HEIGHT,
  MAP_HALF,
  ROAD_HALF_WIDTH,
  ROAD_LINES,
  SIDEWALK,
  SIDEWALK_HEIGHT,
} from "../config/cityLayout";
import { groups } from "../config/collisionGroups";
import { getEdgeMaterial, getNeonMaterial, neon } from "./materials";

const WALL_HEIGHT = 3;
const LOT_COLORS = { buildings: "#120c1e", park: "#0a2424", plaza: "#170f2a" };

// Tramos de calle entre cruces: [inicio, fin] sobre el eje de la calle
const SEGMENTS = (() => {
  const bounds = [-MAP_HALF, ...ROAD_LINES, MAP_HALF];
  return bounds.slice(0, -1).map((a, i) => {
    const b = bounds[i + 1];
    return [a === -MAP_HALF ? a : a + ROAD_HALF_WIDTH, b === MAP_HALF ? b : b - ROAD_HALF_WIDTH];
  });
})();

const box = (w, h, d, x, y, z) => {
  const g = new BoxGeometry(w, h, d);
  g.translate(x, y, z);
  return g;
};

// Contorno rectangular (4 segmentos de línea) a una altura dada
const rectLines = (rects, y) => {
  const pos = [];
  rects.forEach(([x0, x1, z0, z1]) => {
    pos.push(x0, y, z0, x1, y, z0, x1, y, z0, x1, y, z1, x1, y, z1, x0, y, z1, x0, y, z1, x0, y, z0);
  });
  const g = new BufferGeometry();
  g.setAttribute("position", new Float32BufferAttribute(pos, 3));
  return g;
};

// Aceras y lotes fusionados en pocas geometrías (pocas draw calls)
const useBlockGeometry = () =>
  useMemo(() => {
    const sidewalks = city.blocks.map((b) =>
      box(b.x1 - b.x0, SIDEWALK_HEIGHT, b.z1 - b.z0, b.cx, SIDEWALK_HEIGHT / 2, b.cz)
    );
    const lotsByKind = {};
    const lotRects = [];
    city.blocks.forEach((b) => {
      const lx0 = b.x0 + SIDEWALK;
      const lx1 = b.x1 - SIDEWALK;
      const lz0 = b.z0 + SIDEWALK;
      const lz1 = b.z1 - SIDEWALK;
      (lotsByKind[b.kind] ??= []).push(box(lx1 - lx0, LOT_HEIGHT, lz1 - lz0, b.cx, LOT_HEIGHT / 2, b.cz));
      lotRects.push([lx0, lx1, lz0, lz1]);
    });
    return {
      sidewalks: mergeGeometries(sidewalks),
      lots: Object.entries(lotsByKind).map(([kind, list]) => ({ kind, geometry: mergeGeometries(list) })),
      curbs: rectLines(
        city.blocks.map((b) => [b.x0, b.x1, b.z0, b.z1]),
        SIDEWALK_HEIGHT + 0.005
      ),
      lotEdges: rectLines(lotRects, LOT_HEIGHT + 0.005),
    };
  }, []);

// Marcas viales con InstancedMesh: una draw call por tipo
const RoadMarks = ({ items, material, y }) => {
  const mesh = useRef(null);
  useLayoutEffect(() => {
    const dummy = new Object3D();
    items.forEach((m, i) => {
      dummy.position.set(m.x, y, m.z);
      dummy.rotation.set(0, m.rot, 0);
      dummy.scale.set(m.w, 1, m.l);
      dummy.updateMatrix();
      mesh.current.setMatrixAt(i, dummy.matrix);
    });
    mesh.current.instanceMatrix.needsUpdate = true;
    mesh.current.computeBoundingSphere();
  }, [items, y]);

  return (
    <instancedMesh ref={mesh} args={[undefined, material, items.length]} frustumCulled={false}>
      <boxGeometry args={[1, 0.02, 1]} />
    </instancedMesh>
  );
};

const useRoadMarks = () =>
  useMemo(() => {
    const dashes = [];
    const edges = [];
    const crossings = [];
    // Cada calle: a lo largo de Z (x = línea) y a lo largo de X (z = línea)
    const along = (line, p, w, l, list, offset = 0) => {
      list.push({ x: line + offset, z: p, rot: 0, w, l });
      list.push({ x: p, z: line + offset, rot: Math.PI / 2, w, l });
    };
    ROAD_LINES.forEach((line) => {
      SEGMENTS.forEach(([a, b]) => {
        const length = b - a;
        const mid = (a + b) / 2;
        // Líneas de borde continuas
        along(line, mid, 0.14, length, edges, ROAD_HALF_WIDTH - 0.55);
        along(line, mid, 0.14, length, edges, -(ROAD_HALF_WIDTH - 0.55));
        // Línea central discontinua, sin invadir los pasos de cebra
        const start = a === -MAP_HALF ? a + 1 : a + 3.6;
        const end = b === MAP_HALF ? b - 1 : b - 3.6;
        for (let p = start + 0.8; p <= end - 0.8; p += 3.2) along(line, p, 0.2, 1.6, dashes);
      });
      // Pasos de cebra a los cuatro lados de cada cruce
      ROAD_LINES.forEach((cross) => {
        [1, -1].forEach((side) => {
          const p = cross + side * (ROAD_HALF_WIDTH + 1.3);
          for (let k = -ROAD_HALF_WIDTH + 1; k <= ROAD_HALF_WIDTH - 1; k += 1) {
            along(line, p, 0.5, 2, crossings, k);
          }
        });
      });
    });
    return { dashes, edges, crossings };
  }, []);

const BoundaryWalls = () => {
  const length = MAP_HALF * 2;
  const sides = [
    { pos: [0, WALL_HEIGHT / 2, -MAP_HALF], rot: 0 },
    { pos: [0, WALL_HEIGHT / 2, MAP_HALF], rot: 0 },
    { pos: [-MAP_HALF, WALL_HEIGHT / 2, 0], rot: Math.PI / 2 },
    { pos: [MAP_HALF, WALL_HEIGHT / 2, 0], rot: Math.PI / 2 },
  ];
  return (
    <>
      <RigidBody type="fixed" colliders={false}>
        <CuboidCollider args={[MAP_HALF, WALL_HEIGHT, 0.5]} position={[0, WALL_HEIGHT, -MAP_HALF - 0.5]} collisionGroups={groups.wall} />
        <CuboidCollider args={[MAP_HALF, WALL_HEIGHT, 0.5]} position={[0, WALL_HEIGHT, MAP_HALF + 0.5]} collisionGroups={groups.wall} />
        <CuboidCollider args={[0.5, WALL_HEIGHT, MAP_HALF]} position={[-MAP_HALF - 0.5, WALL_HEIGHT, 0]} collisionGroups={groups.wall} />
        <CuboidCollider args={[0.5, WALL_HEIGHT, MAP_HALF]} position={[MAP_HALF + 0.5, WALL_HEIGHT, 0]} collisionGroups={groups.wall} />
      </RigidBody>
      {sides.map((s, i) => (
        <group key={i} position={s.pos} rotation={[0, s.rot, 0]}>
          <mesh>
            <planeGeometry args={[length, WALL_HEIGHT]} />
            <meshBasicMaterial color="#ff2bd6" transparent opacity={0.07} side={DoubleSide} forceSinglePass depthWrite={false} />
          </mesh>
          <mesh position={[0, WALL_HEIGHT / 2, 0]} material={getNeonMaterial("#ff2bd6", 3)}>
            <boxGeometry args={[length, 0.08, 0.08]} />
          </mesh>
        </group>
      ))}
    </>
  );
};

const Ground = () => {
  const blocks = useBlockGeometry();
  const marks = useRoadMarks();
  const size = MAP_HALF * 2 + 60;
  const materials = useMemo(
    () => ({
      dash: getNeonMaterial("#00f0ff", 1.3),
      edge: getNeonMaterial("#ff2bd6", 0.75),
      crossing: getNeonMaterial("#d9d2ff", 0.55),
    }),
    []
  );

  return (
    <>
      <RigidBody type="fixed" colliders={false}>
        <CuboidCollider
          args={[MAP_HALF + 10, 0.5, MAP_HALF + 10]}
          position={[0, -0.5, 0]}
          collisionGroups={groups.ground}
          friction={0.9}
        />
      </RigidBody>

      {/* Asfalto */}
      <mesh rotation-x={-Math.PI / 2}>
        <planeGeometry args={[size, size]} />
        <meshStandardMaterial color="#0b0912" roughness={0.9} metalness={0.15} />
      </mesh>

      {/* Aceras, lotes y bordillos */}
      <mesh geometry={blocks.sidewalks}>
        <meshStandardMaterial color="#2a2142" roughness={0.8} metalness={0.1} />
      </mesh>
      {blocks.lots.map(({ kind, geometry }) => (
        <mesh key={kind} geometry={geometry}>
          <meshStandardMaterial
            color={LOT_COLORS[kind]}
            emissive={kind === "park" ? neon("#0f6b5a", 0.25) : "#000000"}
            roughness={0.85}
            metalness={0.1}
          />
        </mesh>
      ))}
      <lineSegments geometry={blocks.curbs} material={getEdgeMaterial("#b88cff", 1.5)} />
      <lineSegments geometry={blocks.lotEdges} material={getEdgeMaterial("#5a3a9a", 1)} />

      {/* Marcas viales */}
      <RoadMarks items={marks.edges} material={materials.edge} y={0.012} />
      <RoadMarks items={marks.dashes} material={materials.dash} y={0.014} />
      <RoadMarks items={marks.crossings} material={materials.crossing} y={0.013} />

      <BoundaryWalls />
    </>
  );
};

export default Ground;
