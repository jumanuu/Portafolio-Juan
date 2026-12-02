import { useMemo } from "react";
import { RigidBody, TrimeshCollider } from "@react-three/rapier";
import {
  BoxGeometry,
  BufferGeometry,
  CircleGeometry,
  CylinderGeometry,
  DoubleSide,
  Float32BufferAttribute,
  MeshStandardMaterial,
  Path,
  Shape,
  ShapeGeometry,
} from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { city } from "../config/cityLayout";
import { groups } from "../config/collisionGroups";
import {
  distToSkills,
  LAND_OUTLINE,
  MICRO_LAND_OUTLINE,
  MICRO_SEABED_OUTLINE,
  MICRO_SHORE_OUTLINE,
  MOAT_INNER,
  MOAT_OUTER,
  offRoad,
  PLAZA_RADIUS,
  ROAD_HALF_WIDTH,
  ROAD_OUTER,
  ROADS,
  SEABED_DEPTH,
  SHORE_DEPTH,
  SHORE_OUTLINE,
  SKILLS_CENTER,
} from "../config/islandShape";
import { zones } from "../config/zones";
import { getGroundTexture, getSeaFloorMaterial, setWorldUV } from "./groundTextures";
import { withBakedShade } from "./bakedShade";
import { getIslandShade } from "./islandShade";
import { getEdgeMaterial, getNeonMaterial } from "./materials";

const BRIDGE_REACH = 1.5; // el puente (visual) sobresale del foso por cada lado
// TriMeshFlags.FIX_INTERNAL_EDGES de rapier (incluye MERGE_DUPLICATE_VERTICES)
const FIX_INTERNAL_EDGES = 144;
const BRIDGE_COLLIDER_REACH = 0.5; // su collider apenas se solapa con la tierra
// Tamaño (en unidades del mundo) de cada tesela de textura
const TILE = { pavers: 16, sidewalk: 9, asphalt: 9, sand: 12, grass: 7 };

// Material con textura: `color` la tiñe para la noche y una parte de la propia
// textura se suma como emisión para que se lea con poca luz. Lleva la sombra
// horneada de la isla (world/islandShade.js). Se cachea: los suelos iguales comparten material.
const texturedCache = new Map();
const texturedMaterial = (name, { color = "#ffffff", glow = 0.15, roughness = 0.9, metalness = 0.05, ...rest } = {}) => {
  const key = JSON.stringify([name, color, glow, roughness, metalness, rest.side ?? 0]);
  if (!texturedCache.has(key)) {
    const map = getGroundTexture(name);
    const material = new MeshStandardMaterial({
      map,
      color,
      emissiveMap: map,
      emissive: color,
      emissiveIntensity: glow,
      roughness,
      metalness,
      ...rest,
    });
    texturedCache.set(key, withBakedShade(material, getIslandShade()));
  }
  return <primitive object={texturedCache.get(key)} attach="material" />;
};

// --- Ayudas de geometría -----------------------------------------------------

const fromPositions = (pos, index) => {
  const g = new BufferGeometry();
  g.setAttribute("position", new Float32BufferAttribute(pos, 3));
  if (index) g.setIndex(index);
  g.computeVertexNormals();
  return g;
};

const linesGeometry = (pos) => {
  const g = new BufferGeometry();
  g.setAttribute("position", new Float32BufferAttribute(pos, 3));
  return g;
};

// Cinta a lo largo de una carretera entre dos desplazamientos laterales.
// `keep(i)` decide si se dibuja el tramo i → i+1.
const ribbon = (road, offA, offB, y, keep = () => true) => {
  const pos = [];
  const pts = road.points;
  const count = road.closed ? pts.length : pts.length - 1;
  const at = (i, off) => {
    const p = pts[i % pts.length];
    const f = road.frames[i % pts.length];
    return [p[0] + f.nx * off, y, p[1] + f.nz * off];
  };
  for (let i = 0; i < count; i++) {
    if (!keep(i)) continue;
    const a0 = at(i, offA);
    const a1 = at(i, offB);
    const b0 = at(i + 1, offA);
    const b1 = at(i + 1, offB);
    pos.push(...a1, ...b0, ...a0, ...b1, ...b0, ...a1);
  }
  return pos;
};

// Línea (segmentos) a lo largo de una carretera con un desplazamiento lateral
const offsetLine = (road, off, y, keep = () => true) => {
  const pos = [];
  const pts = road.points;
  const count = road.closed ? pts.length : pts.length - 1;
  for (let i = 0; i < count; i++) {
    if (!keep(i)) continue;
    const j = (i + 1) % pts.length;
    const a = pts[i];
    const b = pts[j];
    const fa = road.frames[i];
    const fb = road.frames[j];
    pos.push(a[0] + fa.nx * off, y, a[1] + fa.nz * off, b[0] + fb.nx * off, y, b[1] + fb.nz * off);
  }
  return pos;
};

const nearMoat = (p, reach = BRIDGE_REACH) => {
  const d = distToSkills(p[0], p[1]);
  return d > MOAT_INNER - reach && d < MOAT_OUTER + reach;
};

// --- Cruces -------------------------------------------------------------------

// Distancia al eje de la carretera k. En un extremo abierto el asfalto acaba en
// corte recto: lo que queda más allá del extremo no cuenta como dentro.
const distToRoadAxis = (x, z, k) => {
  const road = ROADS[k];
  const pts = road.points;
  const count = road.closed ? pts.length : pts.length - 1;
  let best = Infinity;
  for (let i = 0; i < count; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    const dx = b[0] - a[0];
    const dz = b[1] - a[1];
    const t = ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1);
    if (!road.closed && ((i === 0 && t < 0) || (i === count - 1 && t > 1))) continue;
    const tc = Math.max(0, Math.min(1, t));
    best = Math.min(best, Math.hypot(x - a[0] - dx * tc, z - a[1] - dz * tc));
  }
  return best;
};

const insideOtherRoad = (x, z, self, width) => ROADS.some((_, k) => k !== self && distToRoadAxis(x, z, k) < width);

// Cruces: extremos de carreteras abiertas que caen sobre otra carretera
const JUNCTIONS = ROADS.flatMap((road, r) =>
  road.closed
    ? []
    : [road.points[0], road.points[road.points.length - 1]].filter((p) => insideOtherRoad(p[0], p[1], r, 1))
);
const JUNCTION_BOX = ROAD_HALF_WIDTH + 1; // sin línea central dentro del cruce
const JUNCTION_CROSSWALK = ROAD_OUTER + 1.6; // distancia del centro del cruce a cada paso de cebra
const nearJunction = (x, z, radius) => JUNCTIONS.some((c) => Math.hypot(c[0] - x, c[1] - z) < radius);

// Punto medio del tramo i → i+1 desplazado `off` a un lado del eje
const segmentMid = (road, i, off) => {
  const pts = road.points;
  const j = (i + 1) % pts.length;
  const fa = road.frames[i % pts.length];
  const fb = road.frames[j];
  return [
    (pts[i % pts.length][0] + pts[j][0] + (fa.nx + fb.nx) * off) / 2,
    (pts[i % pts.length][1] + pts[j][1] + (fa.nz + fb.nz) * off) / 2,
  ];
};

// Paso de cebra de lado a lado de la carretera, centrado en `p`
const crosswalk = (p, f, out) => {
  for (let k = -ROAD_HALF_WIDTH + 0.9; k <= ROAD_HALF_WIDTH - 0.9 + 1e-6; k += 0.9) {
    const cx = p[0] + f.nx * k;
    const cz = p[1] + f.nz * k;
    const corner = (a, b) => [cx + f.tx * a + f.nx * b, 0.028, cz + f.tz * a + f.nz * b];
    const c00 = corner(-1.1, -0.22);
    const c10 = corner(1.1, -0.22);
    const c01 = corner(-1.1, 0.22);
    const c11 = corner(1.1, 0.22);
    out.push(...c01, ...c10, ...c00, ...c11, ...c10, ...c01);
  }
};

// Círculo de segmentos; los tramos que pisan una carretera no se dibujan
const circleLine = ([cx, cz], r, y, segments = 64) => {
  const pos = [];
  for (let i = 0; i < segments; i++) {
    const a0 = (i / segments) * Math.PI * 2;
    const a1 = ((i + 1) / segments) * Math.PI * 2;
    const am = (a0 + a1) / 2;
    if (!offRoad(cx + Math.cos(am) * r, cz + Math.sin(am) * r)) continue;
    pos.push(cx + Math.cos(a0) * r, y, cz + Math.sin(a0) * r, cx + Math.cos(a1) * r, y, cz + Math.sin(a1) * r);
  }
  return pos;
};

const disc = ([cx, cz], r, y, segments = 48) => {
  const g = new CircleGeometry(r, segments);
  g.rotateX(-Math.PI / 2);
  g.translate(cx, y, cz);
  return g;
};

// --- Terreno -----------------------------------------------------------------

// Tierra (con el hueco del foso), islote y franja de playa en rampa
const useTerrain = () =>
  useMemo(() => {
    // Shape está en el plano XY: se usa (x, -z) y luego se gira a XZ
    const land = new Shape(LAND_OUTLINE.map(([x, z]) => ({ x, y: -z })));
    const moat = new Path();
    moat.absarc(SKILLS_CENTER[0], -SKILLS_CENTER[1], MOAT_OUTER, 0, Math.PI * 2, true);
    land.holes.push(moat);
    const landGeometry = new ShapeGeometry(land, 64);
    landGeometry.rotateX(-Math.PI / 2);
    setWorldUV(landGeometry, TILE.pavers);

    const islet = new Shape();
    islet.absarc(SKILLS_CENTER[0], -SKILLS_CENTER[1], MOAT_INNER, 0, Math.PI * 2, false);
    const isletGeometry = new ShapeGeometry(islet, 64);
    isletGeometry.rotateX(-Math.PI / 2);
    setWorldUV(isletGeometry, TILE.pavers);

    // Playa: anillo entre la hierba (y = 0) y la orilla (y = -SHORE_DEPTH), y
    // un fondo marino que baja más (solo visual: ahí ya no hay suelo)
    const seabed = SHORE_OUTLINE.map(([x, z], i) => {
      const [lx, lz] = LAND_OUTLINE[i];
      return [x + (x - lx) * 1.4, z + (z - lz) * 1.4];
    });
    const ring = (inner, outer, yIn, yOut) => {
      const pos = [];
      const index = [];
      const n = inner.length;
      for (let i = 0; i < n; i++) {
        pos.push(inner[i][0], yIn, inner[i][1], outer[i][0], yOut, outer[i][1]);
        const j = (i + 1) % n;
        index.push(i * 2, j * 2, i * 2 + 1, i * 2 + 1, j * 2, j * 2 + 1);
      }
      return fromPositions(pos, index);
    };
    const beach = setWorldUV(ring(LAND_OUTLINE, SHORE_OUTLINE, 0, -SHORE_DEPTH), TILE.sand);
    const seabedGeometry = setWorldUV(ring(SHORE_OUTLINE, seabed, -SHORE_DEPTH, -SEABED_DEPTH), 12);

    // Micro isla del portal: hierba, orilla rocosa y su fondo
    const microLand = new ShapeGeometry(new Shape(MICRO_LAND_OUTLINE.map(([x, z]) => ({ x, y: -z }))), 32);
    microLand.rotateX(-Math.PI / 2);
    setWorldUV(microLand, TILE.grass);
    const microBeach = setWorldUV(ring(MICRO_LAND_OUTLINE, MICRO_SHORE_OUTLINE, 0, -SHORE_DEPTH), TILE.sand);
    const microSeabed = setWorldUV(
      ring(MICRO_SHORE_OUTLINE, MICRO_SEABED_OUTLINE, -SHORE_DEPTH, -SEABED_DEPTH),
      12
    );

    return {
      land: landGeometry,
      islet: isletGeometry,
      beach,
      seabed: seabedGeometry,
      microLand,
      microBeach,
      microSeabed,
      colliderParts: [landGeometry, isletGeometry, beach, microLand, microBeach],
    };
  }, []);

// Carreteras, aceras, marcas, puentes y plazas fusionados en pocas geometrías
const useRoads = () =>
  useMemo(() => {
    const asphalt = [];
    const sidewalk = [];
    const edges = [];
    const dashes = [];
    const crossings = [];
    const curbs = [];
    const bridgeDeck = [];
    const bridgeSides = [];
    const rails = [];

    ROADS.forEach((road, r) => {
      const lift = r * 0.002; // evita parpadeo donde se cruzan
      asphalt.push(...ribbon(road, -ROAD_HALF_WIDTH, ROAD_HALF_WIDTH, 0.02 + lift));
      sidewalk.push(...ribbon(road, -ROAD_OUTER, ROAD_OUTER, 0.012 + lift));
      // Las marcas se cortan donde entran en el asfalto (o la acera) de otra carretera
      const clearOf = (off, width) => (i) => {
        const [x, z] = segmentMid(road, i, off);
        return !insideOtherRoad(x, z, r, width);
      };
      [1, -1].forEach((side) => {
        const e = side * (ROAD_HALF_WIDTH - 0.55);
        edges.push(...ribbon(road, e - 0.08, e + 0.08, 0.024 + lift, clearOf(e, ROAD_HALF_WIDTH + 0.3)));
        curbs.push(...offsetLine(road, side * ROAD_OUTER, 0.03 + lift, clearOf(side * ROAD_OUTER, ROAD_OUTER)));
      });
      dashes.push(
        ...ribbon(road, -0.1, 0.1, 0.026 + lift, (i) => {
          if (Math.floor(i / 2) % 2 !== 0) return false;
          const [x, z] = segmentMid(road, i, 0);
          return !nearJunction(x, z, JUNCTION_BOX) && !insideOtherRoad(x, z, r, ROAD_HALF_WIDTH + 0.5);
        })
      );

      // Puentes sobre el foso
      const pts = road.points;
      const overMoat = (i) => nearMoat(pts[i % pts.length]) && nearMoat(pts[(i + 1) % pts.length]);
      const overMoatTight = (i) =>
        nearMoat(pts[i % pts.length], BRIDGE_COLLIDER_REACH) &&
        nearMoat(pts[(i + 1) % pts.length], BRIDGE_COLLIDER_REACH);
      bridgeDeck.push(...ribbon(road, -ROAD_OUTER, ROAD_OUTER, 0, overMoatTight));
      bridgeSides.push(...ribbon(road, -ROAD_OUTER, ROAD_OUTER, -0.5, overMoat));
      // Barandas del puente: nunca sobre otra carretera (donde dos puentes se
      // cruzan sobre el foso, cada baranda se corta al llegar a la otra calzada)
      [1, -1].forEach((side) => {
        const off = side * ROAD_OUTER;
        const railHere = (i) => overMoat(i) && clearOf(off, ROAD_OUTER + 0.2)(i);
        rails.push(...offsetLine(road, off, 0.75, railHere));
        rails.push(...offsetLine(road, off, 0.35, railHere));
        pts.forEach((p, i) => {
          if (i % 3 !== 0 || !overMoat(i)) return;
          const f = road.frames[i];
          const x = p[0] + f.nx * off;
          const z = p[1] + f.nz * off;
          if (insideOtherRoad(x, z, r, ROAD_OUTER + 0.2)) return;
          rails.push(x, -0.5, z, x, 0.75, z);
        });
      });
    });

    // Pasos de cebra en cada brazo de los cruces: donde la carretera cruza el
    // círculo de radio JUNCTION_CROSSWALK alrededor del centro del cruce
    JUNCTIONS.forEach((c) => {
      ROADS.forEach((road) => {
        const pts = road.points;
        const n = pts.length;
        const dist = (i) => Math.hypot(pts[i][0] - c[0], pts[i][1] - c[1]);
        const start = road.closed ? 0 : 1;
        for (let i = start; i < n; i++) {
          const prev = (i - 1 + n) % n;
          if (dist(prev) < JUNCTION_CROSSWALK !== dist(i) < JUNCTION_CROSSWALK) {
            const inner = dist(i) < dist(prev) ? i : prev;
            crosswalk(pts[inner], road.frames[inner], crossings);
          }
        }
      });
    });

    // Pasos de cebra en la entrada de cada plaza (salvo si ya hay un cruce)
    zones.forEach((zone) => {
      let best = null;
      ROADS.forEach((road) =>
        road.points.forEach((p, i) => {
          const d = Math.hypot(p[0] - zone.position[0], p[1] - zone.position[1]);
          if (!best || d < best.d) best = { d, road, i };
        })
      );
      const p = best.road.points[best.i];
      if (nearJunction(p[0], p[1], JUNCTION_CROSSWALK + 6)) return;
      crosswalk(p, best.road.frames[best.i], crossings);
    });

    // Plazas y zonas verdes
    const plazas = mergeGeometries(zones.map((z) => disc(z.position, PLAZA_RADIUS, 0.014)));
    const plazaEdges = zones.flatMap((z) => circleLine(z.position, PLAZA_RADIUS, 0.03));
    const parks = mergeGeometries(city.greenPatches.map((p) => disc(p.center, p.radius, 0.006)));

    // Losas bajo los edificios, con su borde
    const pads = mergeGeometries(
      city.buildings.map((b) => {
        const g = new BoxGeometry(b.w + 1.6, 0.06, b.d + 1.6);
        g.translate(b.x, 0.03, b.z);
        return g;
      })
    );
    const padEdges = city.buildings.flatMap((b) => {
      const x0 = b.x - b.w / 2 - 0.8;
      const x1 = b.x + b.w / 2 + 0.8;
      const z0 = b.z - b.d / 2 - 0.8;
      const z1 = b.z + b.d / 2 + 0.8;
      const y = 0.065;
      return [x0, y, z0, x1, y, z0, x1, y, z0, x1, y, z1, x1, y, z1, x0, y, z1, x0, y, z1, x0, y, z0];
    });

    return {
      asphalt: setWorldUV(fromPositions(asphalt), TILE.asphalt),
      sidewalk: setWorldUV(fromPositions(sidewalk), TILE.sidewalk),
      edges: fromPositions(edges),
      dashes: fromPositions(dashes),
      crossings: fromPositions(crossings),
      curbs: linesGeometry(curbs),
      bridgeDeck,
      bridgeSides: fromPositions(bridgeSides),
      rails: linesGeometry(rails),
      plazas: setWorldUV(plazas, TILE.sidewalk),
      plazaEdges: linesGeometry(plazaEdges),
      parks: setWorldUV(parks, TILE.grass),
      pads: setWorldUV(pads, TILE.pavers),
      padEdges: linesGeometry(padEdges),
    };
  }, []);

// Paredes del foso (cilindros abiertos) con borde neón
const Moat = () => {
  const geometry = useMemo(() => {
    const walls = [MOAT_INNER, MOAT_OUTER].map((r) => {
      const g = new CylinderGeometry(r, r, 3, 72, 1, true);
      g.translate(SKILLS_CENTER[0], -1.5, SKILLS_CENTER[1]);
      return g;
    });
    return {
      walls: mergeGeometries(walls),
      edges: linesGeometry([
        ...circleLine(SKILLS_CENTER, MOAT_INNER, 0.02, 96),
        ...circleLine(SKILLS_CENTER, MOAT_OUTER, 0.02, 96),
      ]),
    };
  }, []);
  return (
    <>
      <mesh geometry={geometry.walls}>
        <meshStandardMaterial color="#1a1430" roughness={0.7} metalness={0.3} side={DoubleSide} />
      </mesh>
      <lineSegments geometry={geometry.edges} material={getEdgeMaterial("#4d8bff", 2)} />
    </>
  );
};

const Ground = () => {
  const terrain = useTerrain();
  const roads = useRoads();
  // Todo el suelo en un único trimesh: con FIX_INTERNAL_EDGES rapier ignora las
  // aristas entre triángulos vecinos y el coche no se engancha en las juntas
  const groundCollider = useMemo(() => {
    const vertices = [];
    const indices = [];
    terrain.colliderParts.forEach((g) => {
      const offset = vertices.length / 3;
      vertices.push(...g.attributes.position.array);
      g.index.array.forEach((i) => indices.push(i + offset));
    });
    const offset = vertices.length / 3;
    vertices.push(...roads.bridgeDeck);
    for (let i = 0; i < roads.bridgeDeck.length / 3; i++) indices.push(offset + i);
    return [new Float32Array(vertices), new Uint32Array(indices), FIX_INTERNAL_EDGES];
  }, [terrain, roads]);

  return (
    <>
      <RigidBody type="fixed" colliders={false}>
        <TrimeshCollider args={groundCollider} collisionGroups={groups.ground} friction={0.9} />
      </RigidBody>

      {/* Suelo de la ciudad (adoquines), islote, playa y fondo marino */}
      <mesh receiveShadow geometry={terrain.land}>{texturedMaterial("pavers", { color: "#857d9e", glow: 0.2 })}</mesh>
      <mesh receiveShadow geometry={terrain.islet}>{texturedMaterial("pavers", { color: "#857d9e", glow: 0.2 })}</mesh>
      <mesh receiveShadow geometry={terrain.beach}>
        {texturedMaterial("sand", { color: "#f2e2cc", glow: 0.35, roughness: 1, side: DoubleSide })}
      </mesh>
      <mesh geometry={terrain.seabed} material={getSeaFloorMaterial()} />
      <mesh receiveShadow geometry={terrain.microLand}>{texturedMaterial("grass", { color: "#cfe8c0", glow: 0.3, roughness: 1 })}</mesh>
      <mesh receiveShadow geometry={terrain.microBeach}>
        {texturedMaterial("sand", { color: "#a89c92", glow: 0.22, roughness: 1, side: DoubleSide })}
      </mesh>
      <mesh geometry={terrain.microSeabed} material={getSeaFloorMaterial()} />
      <Moat />

      {/* Zonas verdes y plazas */}
      <mesh receiveShadow geometry={roads.parks}>{texturedMaterial("grass", { color: "#d8ffc8", glow: 0.4, roughness: 1 })}</mesh>
      <mesh receiveShadow geometry={roads.plazas}>{texturedMaterial("pavers", { color: "#a097bd", glow: 0.24 })}</mesh>
      <lineSegments geometry={roads.plazaEdges} material={getEdgeMaterial("#b88cff", 1.5)} />
      <mesh receiveShadow geometry={roads.pads}>{texturedMaterial("pavers", { color: "#584f72", glow: 0.12 })}</mesh>
      <lineSegments geometry={roads.padEdges} material={getEdgeMaterial("#5a3a9a", 1)} />

      {/* Carreteras */}
      <mesh receiveShadow geometry={roads.sidewalk}>
        {texturedMaterial("pavers", { color: "#958cb2", glow: 0.22, side: DoubleSide })}
      </mesh>
      <mesh receiveShadow geometry={roads.asphalt}>
        {texturedMaterial("asphalt", { color: "#c9c2dc", glow: 0.3, metalness: 0.15, side: DoubleSide })}
      </mesh>
      <mesh geometry={roads.edges} material={getNeonMaterial("#1a7dff", 1.3)} />
      <mesh geometry={roads.dashes} material={getNeonMaterial("#ffffff", 1.1)} />
      <mesh geometry={roads.crossings} material={getNeonMaterial("#f2efff", 0.7)} />
      <lineSegments geometry={roads.curbs} material={getEdgeMaterial("#b88cff", 1.5)} />

      {/* Puentes */}
      <mesh geometry={roads.bridgeSides}>
        <meshStandardMaterial color="#1a1130" roughness={0.4} metalness={0.7} side={DoubleSide} />
      </mesh>
      <lineSegments geometry={roads.rails} material={getEdgeMaterial("#4d8bff", 2.2)} />
    </>
  );
};

export default Ground;
