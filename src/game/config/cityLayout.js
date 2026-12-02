import {
  distToSkills,
  fromPolar,
  inMoat,
  isDryLand,
  islandPolar,
  landRadius,
  LIGHTHOUSE,
  MICRO_CENTER,
  microRadius,
  MOAT_INNER,
  MOAT_OUTER,
  nearestOnRoads,
  outward,
  PIER_ANGLE,
  PIER_DIR,
  PIER_LENGTH,
  PIER_WIDTH,
  PLATEAU_CENTER,
  plateauHeight,
  PLAZA_RADIUS,
  ROAD_HALF_WIDTH,
  ROADS,
  SHORE_OUTLINE,
  SIDEWALK_WIDTH,
  shoreDistance,
  toWorld,
} from "./islandShape";
import { PIECE_CLEAR, PIECES } from "./quest";
import { zones } from "./zones";
import { GENERIC_DESIGNS, SECTION_DESIGNS } from "../world/billboardTextures";

export { nearestRoadPoint } from "./islandShape";

// Contenido de la isla: edificios agrupados alrededor de cada sección, objetos
// urbanos junto a las carreteras, zonas verdes, playa, aliens y carteles.
// Todo se genera con una semilla para que la isla sea siempre la misma.
export const MAP_HALF = Math.ceil(Math.max(...SHORE_OUTLINE.map(([x, z]) => Math.max(Math.abs(x), Math.abs(z))))) + 2;
export const PROP_Y = 0.05;

export const NEON = ["#00f0ff", "#ff2bd6", "#b88cff", "#39ff88"];
const WINDOW_TINTS = ["#7df9ff", "#ff7ae6", "#cdb4ff", "#fff3a8"];
const ALIEN_SKINS = ["#39ff88", "#7dffcf", "#b88cff", "#7df9ff", "#c6ff4d"];
const ANTENNA_TIPS = ["#ff2bd6", "#00f0ff", "#ffe14d"];
const TREE_GLOWS = ["#39ff88", "#00f0ff", "#b88cff", "#ff2bd6"];
const CRITTER_SKINS = ["#ff7ae6", "#7df9ff", "#c6ff4d", "#ffb86b", "#b88cff"];
const TOWEL_COLORS = ["#ff2bd6", "#00f0ff", "#ffe14d", "#39ff88"];

// Distritos: alturas y probabilidad de torre
const DISTRICTS = {
  core: { name: "core", tower: 0.1, low: 4, high: 9, towerLow: 9, towerHigh: 12 },
  downtown: { name: "downtown", tower: 0.3, low: 6, high: 15, towerLow: 14, towerHigh: 20 },
  midtown: { name: "midtown", tower: 0.35, low: 7, high: 16, towerLow: 15, towerHigh: 24 },
  outskirts: { name: "outskirts", tower: 0.1, low: 3.5, high: 9, towerLow: 9, towerHigh: 13 },
};

// Distrito de los edificios que rodean cada sección
const SECTION_DISTRICT = {
  inicio: "core",
  megaguay: "downtown",
  skills: "downtown",
  freelance: "midtown",
  education: "outskirts",
  contact: "outskirts",
  feedback: "core",
};

// Formas de edificio por distrito (ver buildings/archetypes.js). Las torres
// usan su propia lista. La ruptura de cada forma es la de DEFAULT_BREAKS salvo
// que se indique en BREAK_OVERRIDES.
export const ARCHETYPES = {
  core: { lots: ["block", "dome", "saucer", "stepped"], tower: ["ringed"] },
  downtown: { lots: ["stepped", "block", "ringed", "twisted"], tower: ["ringed", "stepped", "twisted"] },
  midtown: { lots: ["stepped", "twisted", "crystals", "block"], tower: ["twisted", "stepped", "crystals"] },
  outskirts: { lots: ["dome", "saucer", "crystals", "block"], tower: ["dome", "saucer"] },
};
export const BREAK_OVERRIDES = {};

// Zonas verdes (pantalla): árboles, arbustos, palmeras y animales
const GREEN_PATCHES = [
  { c: [-36, 64], r: 13 },
  { c: [-86, -14], r: 11 },
  { c: [0, -58], r: 13 },
  { c: [34, 64], r: 12 },
  { c: [-18, 20], r: 7 },
].map((p) => ({ center: toWorld(p.c), radius: p.r }));

export const CAR_SPAWN_TARGET = zones[0].position;

const mulberry32 = (seed) => () => {
  let t = (seed += 0x6d2b79f5);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

const ROAD_CLEAR = ROAD_HALF_WIDTH + SIDEWALK_WIDTH;

const generateCity = (seed) => {
  const rand = mulberry32(seed);
  const range = (a, b) => a + rand() * (b - a);
  const pick = (arr) => arr[Math.floor(rand() * arr.length)];
  const shapeRand = mulberry32(seed ^ 0x5eed);

  const buildings = [];
  const props = [];
  const trees = [];
  const bushes = [];
  const palms = [];
  const billboards = [];
  const towels = [];
  const umbrellas = [];
  // Círculos ocupados (x, z, r) para que nada se pise
  const taken = [];
  taken.push({ x: LIGHTHOUSE[0], z: LIGHTHOUSE[1], r: 4.5 });

  const isFree = (x, z, r) => !taken.some((t) => Math.hypot(t.x - x, t.z - z) < t.r + r);
  const awayFromZones = (x, z, r, gap = PLAZA_RADIUS) =>
    zones.every((zone) => Math.hypot(zone.position[0] - x, zone.position[1] - z) > gap + r);
  const inPatch = (x, z, pad = 0) =>
    GREEN_PATCHES.some((p) => Math.hypot(p.center[0] - x, p.center[1] - z) < p.radius + pad);
  const clearOfMoat = (x, z, r) => {
    const d = distToSkills(x, z);
    return d < MOAT_INNER - r || d > MOAT_OUTER + r;
  };

  // --- Carteles: junto a la carretera, de frente a la cámara (hacia +x, +z)
  const usedDesigns = new Set();
  let genericIndex = 0;
  const nextGeneric = () => {
    // Primero los genéricos; luego los de sección que no tocaron cerca de la suya
    const free = [...GENERIC_DESIGNS, ...Object.values(SECTION_DESIGNS)].filter((d) => !usedDesigns.has(d));
    // Si hubiera más carteles que diseños, vuelve a empezar la lista
    return free.length ? free[0] : GENERIC_DESIGNS[genericIndex++ % GENERIC_DESIGNS.length];
  };
  ROADS.forEach((road, r) => {
    const step = r === 0 ? 24 : 20;
    for (let i = 12; i < road.points.length; i += step) {
      const [px, pz] = road.points[i];
      const f = road.frames[i];
      const side = billboards.length % 2 === 0 ? 1 : -1;
      const x = px + f.nx * side * (ROAD_CLEAR + 1.6);
      const z = pz + f.nz * side * (ROAD_CLEAR + 1.6);
      if (!isDryLand(x, z, 2) || !clearOfMoat(x, z, 2.5)) continue;
      if (!awayFromZones(x, z, 2.5, PLAZA_RADIUS + 1)) continue;
      if (nearestOnRoads(x, z).dist < ROAD_CLEAR + 1) continue;
      if (!isFree(x, z, 2.5)) continue;
      // Cerca de MegaGuay o Freelance: su cartel (una sola vez).
      // El resto toma el siguiente diseño libre: no se repite ninguno.
      const nearZone = zones.find((zn) => Math.hypot(zn.position[0] - x, zn.position[1] - z) < 30);
      const own = nearZone && SECTION_DESIGNS[nearZone.id];
      const design = own && !usedDesigns.has(own) ? own : nextGeneric();
      usedDesigns.add(design);
      billboards.push({
        id: billboards.length,
        x,
        z,
        yaw: Math.PI / 4,
        design,
        w: 3.2,
        h: 5.2,
        lift: range(2.6, 4.2),
      });
      taken.push({ x, z, r: 2.2 });
    }
  });

  // --- Edificios
  const addBuilding = (x, z, w, d, h, district, isTower) => {
    const list = ARCHETYPES[district.name][isTower ? "tower" : "lots"];
    const archetype = list[Math.floor(shapeRand() * list.length)];
    buildings.push({
      id: buildings.length,
      x,
      z,
      w,
      d,
      h,
      edge: pick(NEON),
      windows: pick(WINDOW_TINTS),
      archetype,
      breakStyle: BREAK_OVERRIDES[archetype],
      seed: Math.floor(shapeRand() * 1e9),
    });
    taken.push({ x, z, r: Math.hypot(w, d) / 2 + 0.6 });
  };

  const tryBuilding = (x, z, district) => {
    const isTower = rand() < district.tower;
    const w = isTower ? range(7, 9.5) : range(4.5, 8);
    const d = isTower ? range(7, 9.5) : range(4.5, 8);
    const r = Math.hypot(w, d) / 2;
    if (!isDryLand(x, z) || shoreDistance(x, z) < r + 2) return false;
    if (!clearOfMoat(x, z, r + 1)) return false;
    if (nearestOnRoads(x, z).dist < ROAD_CLEAR + r + 0.4) return false;
    if (!awayFromZones(x, z, r, PLAZA_RADIUS + 1.5)) return false;
    if (inPatch(x, z, r) || !isFree(x, z, r)) return false;
    const h = isTower ? range(district.towerLow, district.towerHigh) : range(district.low, district.high);
    addBuilding(x, z, w, d, h, district, isTower);
    return true;
  };

  // Grupos alrededor de cada sección
  zones.forEach((zone) => {
    const district = DISTRICTS[SECTION_DISTRICT[zone.id]];
    const [cx, cz] = zone.position;
    let placed = 0;
    for (let tries = 0; tries < 260 && placed < 18; tries++) {
      const angle = rand() * Math.PI * 2;
      const dist = range(PLAZA_RADIUS + 4, 36);
      if (tryBuilding(cx + Math.cos(angle) * dist, cz + Math.sin(angle) * dist, district)) placed++;
    }
  });

  // Relleno urbano entre secciones
  for (let tries = 0; tries < 2500 && buildings.length < 132; tries++) {
    const a = range(-Math.PI, Math.PI);
    const [x, z] = fromPolar(a, landRadius(a) * Math.sqrt(rand()));
    if (!awayFromZones(x, z, 0, 22)) continue;
    const [, rPolar] = islandPolar(x, z);
    tryBuilding(x, z, rPolar < 50 ? DISTRICTS.downtown : rPolar < 78 ? DISTRICTS.midtown : DISTRICTS.outskirts);
  }

  // --- Objetos urbanos
  const addProp = (type, x, z, yaw, y = PROP_Y) => {
    props.push({ id: props.length, type, x, z, y, yaw, tint: pick(NEON) });
    taken.push({ x, z, r: type === "busStop" ? 1.8 : 0.8 });
  };
  const propSpot = (x, z, r) => isDryLand(x, z, 0.5) && clearOfMoat(x, z, r) && isFree(x, z, r);

  // Farolas cada ~14 unidades, alternando lados, mirando a la calzada
  ROADS.forEach((road) => {
    road.points.forEach(([px, pz], i) => {
      if (i % 12 !== 6) return;
      const f = road.frames[i];
      const side = Math.floor(i / 12) % 2 === 0 ? 1 : -1;
      const x = px + f.nx * side * (ROAD_HALF_WIDTH + 1.4);
      const z = pz + f.nz * side * (ROAD_HALF_WIDTH + 1.4);
      if (!propSpot(x, z, 0.8) || !awayFromZones(x, z, 0.5, PLAZA_RADIUS - 1)) return;
      if (nearestOnRoads(x, z).dist < ROAD_HALF_WIDTH + 0.9) return;
      addProp("lamp", x, z, Math.atan2(px - x, pz - z));
    });
  });

  // Cada sección: parada de bus al otro lado de la calle, bancos mirando al
  // holograma y alguna caneca
  zones.forEach((zone) => {
    const [cx, cz] = zone.position;
    const road = nearestOnRoads(cx, cz);
    const ox = (cx - road.x) / (road.dist || 1);
    const oz = (cz - road.z) / (road.dist || 1);
    const sx = road.x - ox * (ROAD_HALF_WIDTH + 1.8);
    const sz = road.z - oz * (ROAD_HALF_WIDTH + 1.8);
    // Solo en la acera: si al otro lado pasa otra carretera, no hay parada
    const onOtherRoad = nearestOnRoads(sx, sz).dist < ROAD_HALF_WIDTH + 1.2;
    if (!onOtherRoad && propSpot(sx, sz, 1.8)) addProp("busStop", sx, sz, Math.atan2(ox, oz));

    for (let k = 0; k < 6; k++) {
      const angle = (k / 6) * Math.PI * 2 + 0.5;
      const bx = cx + Math.cos(angle) * (PLAZA_RADIUS - 1.4);
      const bz = cz + Math.sin(angle) * (PLAZA_RADIUS - 1.4);
      if (nearestOnRoads(bx, bz).dist < ROAD_CLEAR + 0.5 || !propSpot(bx, bz, 0.9)) continue;
      addProp(k % 3 === 2 ? "trash" : "bench", bx, bz, Math.atan2(cx - bx, cz - bz));
    }
  });

  // --- Zonas verdes
  GREEN_PATCHES.forEach((patch) => {
    const [cx, cz] = patch.center;
    const area = patch.radius * patch.radius;
    const treeTarget = Math.round(area / 22);
    for (let tries = 0, n = 0; tries < 80 && n < treeTarget; tries++) {
      const a = rand() * Math.PI * 2;
      const d = Math.sqrt(rand()) * (patch.radius - 1);
      const x = cx + Math.cos(a) * d;
      const z = cz + Math.sin(a) * d;
      if (!propSpot(x, z, 1.4) || nearestOnRoads(x, z).dist < ROAD_CLEAR + 1) continue;
      trees.push({ x, z, height: range(2.4, 4), size: range(0.9, 1.5), glow: pick(TREE_GLOWS) });
      taken.push({ x, z, r: 1.4 });
      n++;
    }
    for (let k = 0; k < Math.round(area / 12); k++) {
      const a = rand() * Math.PI * 2;
      const d = Math.sqrt(rand()) * patch.radius;
      const x = cx + Math.cos(a) * d;
      const z = cz + Math.sin(a) * d;
      if (!isDryLand(x, z) || nearestOnRoads(x, z).dist < ROAD_HALF_WIDTH + 0.6) continue;
      bushes.push({ x, z, size: range(0.6, 1.2), glow: pick(TREE_GLOWS), yaw: rand() * Math.PI * 2 });
    }
    for (let k = 0; k < 3; k++) {
      const a = rand() * Math.PI * 2;
      const d = range(0.3, 0.9) * patch.radius;
      const x = cx + Math.cos(a) * d;
      const z = cz + Math.sin(a) * d;
      if (!propSpot(x, z, 1.2) || nearestOnRoads(x, z).dist < ROAD_CLEAR + 1) continue;
      palms.push({ x, z, height: range(4.5, 6.5), lean: range(-0.35, 0.35), yaw: rand() * Math.PI * 2 });
      taken.push({ x, z, r: 1.2 });
    }
  });

  // Arbustos en el islote de Skills y alrededor de las plazas
  zones.forEach((zone) => {
    const [cx, cz] = zone.position;
    const inner = zone.id === "skills";
    for (let k = 0; k < (inner ? 14 : 6); k++) {
      const a = rand() * Math.PI * 2;
      const d = inner ? range(PLAZA_RADIUS, MOAT_INNER - 1) : range(PLAZA_RADIUS + 0.5, PLAZA_RADIUS + 3);
      const x = cx + Math.cos(a) * d;
      const z = cz + Math.sin(a) * d;
      if (!isDryLand(x, z) || nearestOnRoads(x, z).dist < ROAD_CLEAR || !isFree(x, z, 0.6)) continue;
      bushes.push({ x, z, size: range(0.5, 1), glow: pick(TREE_GLOWS), yaw: rand() * Math.PI * 2 });
    }
  });

  // --- Playa: palmeras en la arena seca, toallas, sombrillas y muelle
  const sandRadius = (a, inset) => landRadius(a) + inset;

  // Muelle: empieza en la hierba (para subir sin escalón) y llega a la micro isla
  const pierStart = fromPolar(PIER_ANGLE, landRadius(PIER_ANGLE) - 1);
  const [pox, poz] = outward(PIER_ANGLE);
  const pier = { x: pierStart[0], z: pierStart[1], yaw: Math.atan2(pox, poz), length: PIER_LENGTH, width: PIER_WIDTH };
  for (let s = 0; s <= pier.length; s += 2) {
    taken.push({ x: pier.x + pox * s, z: pier.z + poz * s, r: PIER_WIDTH / 2 + 0.9 });
  }
  for (let a = -Math.PI; a < Math.PI; a += 0.09) {
    if (rand() < 0.45) continue;
    const [x, z] = fromPolar(a, sandRadius(a, range(1.2, 3.5)));
    if (Math.hypot(x - LIGHTHOUSE[0], z - LIGHTHOUSE[1]) < 10 || !isFree(x, z, 1.2)) continue;
    if (nearestOnRoads(x, z).dist < ROAD_CLEAR + 1) continue;
    palms.push({ x, z, height: range(4.5, 7), lean: range(0.2, 0.5), yaw: Math.atan2(...outward(a)) });
    taken.push({ x, z, r: 1.2 });
  }

  // Aliens de playa sobre toallas, en las playas que se ven mejor (abajo e izquierda)
  const beachSpots = [];
  const beachAngles = [0.95, 1.15, 1.35, 1.6, 1.85, 2.05, 2.3, 2.55, 2.8, 3.05, -2.95, 0.5];
  beachAngles.forEach((a) => {
    const [x, z] = fromPolar(a, sandRadius(a, 4.2));
    if (!isFree(x, z, 1.6)) return;
    const [ox, oz] = outward(a);
    const yaw = Math.atan2(-ox, -oz); // la cabeza hacia tierra
    const color = TOWEL_COLORS[beachSpots.length % TOWEL_COLORS.length];
    towels.push({ x, z, yaw, color });
    beachSpots.push({ x, z, yaw });
    taken.push({ x, z, r: 1.6 });
    if (beachSpots.length % 2 === 1) {
      const ux = x + oz * 1.9;
      const uz = z - ox * 1.9;
      umbrellas.push({ x: ux, z: uz, color: pick(TOWEL_COLORS), tilt: range(-0.15, 0.15) });
      taken.push({ x: ux, z: uz, r: 1 });
    }
  });

  // --- Aliens y animales
  // Caminos para los aliens de calle: las dos aceras de cada carretera
  const paths = [];
  ROADS.forEach((road) => {
    [1, -1].forEach((side) => {
      const points = [];
      for (let i = 0; i < road.points.length; i += 3) {
        const [px, pz] = road.points[i];
        const f = road.frames[i];
        points.push([px + f.nx * side * (ROAD_HALF_WIDTH + 1), pz + f.nz * side * (ROAD_HALF_WIDTH + 1)]);
      }
      paths.push({ closed: road.closed, points });
    });
  });

  const alienBase = () => ({
    kind: "alien",
    skin: pick(ALIEN_SKINS),
    tip: pick(ANTENNA_TIPS),
    scale: range(0.85, 1.15),
    speed: range(1.1, 1.9),
  });

  const aliens = [];
  // Plaza: uno por sección (primero en la lista: siempre se muestran)
  zones.forEach((zone) => {
    const a = rand() * Math.PI * 2;
    const home = { center: zone.position, radius: 4.2 };
    aliens.push({
      ...alienBase(),
      mode: "plaza",
      home,
      start: [zone.position[0] + Math.cos(a) * 3, zone.position[1] + Math.sin(a) * 3],
    });
  });
  // Calle
  for (let k = 0; k < 16; k++) {
    const path = k % paths.length;
    const idx = Math.floor(rand() * paths[path].points.length);
    aliens.push({
      ...alienBase(),
      mode: "road",
      path,
      idx,
      dir: rand() < 0.5 ? 1 : -1,
      start: paths[path].points[idx],
    });
  }
  // Playa: tumbados sobre la toalla
  beachSpots.forEach((spot) => {
    aliens.push({ ...alienBase(), mode: "rest", towel: spot, start: [spot.x, spot.z] });
  });
  // Animales alienígenas en las zonas verdes
  GREEN_PATCHES.forEach((patch, p) => {
    const count = p === GREEN_PATCHES.length - 1 ? 1 : 2 + (p % 2);
    for (let k = 0; k < count; k++) {
      const a = rand() * Math.PI * 2;
      const d = rand() * patch.radius * 0.5;
      aliens.push({
        kind: "critter",
        skin: pick(CRITTER_SKINS),
        tip: pick(ANTENNA_TIPS),
        scale: range(0.8, 1.1),
        speed: range(1.3, 2.2),
        mode: "plaza",
        home: { center: patch.center, radius: patch.radius * 0.75 },
        start: [patch.center[0] + Math.cos(a) * d, patch.center[1] + Math.sin(a) * d],
      });
    }
  });
  aliens.forEach((a, i) => {
    a.id = i;
  });

  // Palmeras de la micro isla: en su hierba (fuera de la meseta y la escalera) y
  // dos sobre la meseta, a los lados del arco
  [0.6, 1.3, 2.2, 2.65, -2.6, -1.8, -1.0].forEach((rel) => {
    const a = Math.atan2(-poz, -pox) + Math.PI + rel;
    const r = microRadius(a) - range(1.4, 2.4);
    const x = MICRO_CENTER[0] + Math.cos(a) * r;
    const z = MICRO_CENTER[1] + Math.sin(a) * r;
    if (plateauHeight(x, z) !== null) return;
    palms.push({ x, z, height: range(4.5, 6.5), lean: range(0.25, 0.5), yaw: Math.atan2(Math.cos(a), Math.sin(a)) });
  });
  [-1, 1].forEach((side) => {
    const x = PLATEAU_CENTER[0] + PIER_DIR[0] * 2.6 + -PIER_DIR[1] * side * 4.6;
    const z = PLATEAU_CENTER[1] + PIER_DIR[1] * 2.6 + PIER_DIR[0] * side * 4.6;
    palms.push({ x, z, height: range(5, 6), lean: range(0.2, 0.35), yaw: Math.atan2(-PIER_DIR[1] * side, PIER_DIR[0] * side) });
  });

  // Nada encima de las piezas de la misión (se filtra al final para no cambiar la semilla)
  const clearOfPieces = (o, r = 0) => PIECES.every((p) => Math.hypot(p.x - o.x, p.z - o.z) > PIECE_CLEAR + r);
  return {
    buildings: buildings.filter((b) => clearOfPieces(b, Math.max(b.w, b.d) / 2)),
    props: props.filter((o) => clearOfPieces(o)),
    trees: trees.filter((o) => clearOfPieces(o)),
    bushes: bushes.filter((o) => clearOfPieces(o)),
    palms: palms.filter((o) => clearOfPieces(o)),
    billboards: billboards.filter((o) => clearOfPieces(o, 2)),
    towels,
    umbrellas: umbrellas.filter((o) => clearOfPieces(o)),
    pier,
    paths,
    aliens,
    greenPatches: GREEN_PATCHES,
  };
};

export const city = generateCity(1337);

// Salida: sobre la carretera más cercana a Inicio, mirando hacia la plaza
const spawnRoad = nearestOnRoads(CAR_SPAWN_TARGET[0], CAR_SPAWN_TARGET[1]);
export const CAR_SPAWN = {
  x: spawnRoad.x,
  z: spawnRoad.z,
  yaw: Math.atan2(CAR_SPAWN_TARGET[0] - spawnRoad.x, CAR_SPAWN_TARGET[1] - spawnRoad.z),
};

// true si el punto no es tierra firme o lo ocupa un edificio o un cartel
// Altura de la cubierta del muelle si (x, z) está sobre él; si no, null
export const pierHeight = (x, z) => {
  const { pier } = city;
  const dx = x - pier.x;
  const dz = z - pier.z;
  const along = dx * Math.sin(pier.yaw) + dz * Math.cos(pier.yaw);
  const across = dx * Math.cos(pier.yaw) - dz * Math.sin(pier.yaw);
  return along > -0.5 && along < pier.length + 0.5 && Math.abs(across) < pier.width / 2 + 0.3 ? 0.03 : null;
};

export const isBlocked = (x, z, pad = 0.5) =>
  !isDryLand(x, z) ||
  inMoat(x, z) ||
  city.buildings.some((b) => Math.abs(x - b.x) < b.w / 2 + pad && Math.abs(z - b.z) < b.d / 2 + pad) ||
  city.billboards.some((b) => Math.hypot(x - b.x, z - b.z) < 0.8 + pad);
