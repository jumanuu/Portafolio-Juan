import { HUB, zones } from "./zones";

// Ciudad de 8 x 8 manzanas. Las calles pasan cada 28 unidades y tienen 10 de
// ancho; cada manzana mide 18 x 18, con una acera de 2.8 alrededor del lote.
// Todo se genera con una semilla para que la ciudad sea siempre la misma.
export const ROAD_SPACING = 28;
export const ROAD_HALF_WIDTH = 5;
export const ROAD_LINES = [-84, -56, -28, 0, 28, 56, 84];
export const BLOCK_SIZE = ROAD_SPACING - ROAD_HALF_WIDTH * 2;
export const MAP_HALF = ROAD_LINES[ROAD_LINES.length - 1] + ROAD_HALF_WIDTH + BLOCK_SIZE;
export const SIDEWALK = 2.8;
export const SIDEWALK_HEIGHT = 0.08;
export const LOT_HEIGHT = 0.1;

// Distancias desde el borde de la manzana (hacia dentro)
const ALIEN_LANE = ROAD_HALF_WIDTH + 0.7; // los aliens caminan junto al bordillo
const PROP_INSET = 2.0; // los objetos urbanos van pegados al lote

const BLOCK_SPANS = [
  [-MAP_HALF, ROAD_LINES[0] - ROAD_HALF_WIDTH],
  ...ROAD_LINES.slice(0, -1).map((r) => [r + ROAD_HALF_WIDTH, r + ROAD_SPACING - ROAD_HALF_WIDTH]),
  [ROAD_LINES[ROAD_LINES.length - 1] + ROAD_HALF_WIDTH, MAP_HALF],
];

// Manzanas fijas como parque (además de las aleatorias en las afueras)
const FIXED_PARKS = [
  [-14, 14],
  [70, -14],
  [-70, -42],
];

export const NEON = ["#00f0ff", "#ff2bd6", "#b88cff", "#39ff88"];
const WINDOW_TINTS = ["#7df9ff", "#ff7ae6", "#cdb4ff", "#fff3a8"];
const ALIEN_SKINS = ["#39ff88", "#7dffcf", "#b88cff", "#7df9ff", "#c6ff4d"];
const ANTENNA_TIPS = ["#ff2bd6", "#00f0ff", "#ffe14d"];
const TREE_GLOWS = ["#39ff88", "#00f0ff", "#b88cff", "#ff2bd6"];

export const CAR_SPAWN = { x: 3.5, z: 3.5, yaw: (-3 * Math.PI) / 4 };
export const ALIEN_COUNT = 28;

const mulberry32 = (seed) => () => {
  let t = (seed += 0x6d2b79f5);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

const near = (a, b) => Math.abs(a - b) < 1;
const isZoneBlock = (cx, cz) => zones.some((z) => near(z.position[0], cx) && near(z.position[1], cz));
const isFixedPark = (cx, cz) => FIXED_PARKS.some(([x, z]) => near(x, cx) && near(z, cz));

// Distrito según la distancia al centro: define alturas y densidad
const DISTRICTS = {
  core: { name: "core", tower: 0.1, low: 4, high: 9, towerLow: 9, towerHigh: 12, park: 0 },
  downtown: { name: "downtown", tower: 0.3, low: 6, high: 15, towerLow: 14, towerHigh: 20, park: 0 },
  midtown: { name: "midtown", tower: 0.4, low: 8, high: 18, towerLow: 16, towerHigh: 26, park: 0.1 },
  outskirts: { name: "outskirts", tower: 0.1, low: 3.5, high: 9, towerLow: 9, towerHigh: 13, park: 0.25 },
};

// Formas de edificio por distrito (ver buildings/archetypes.js). Las torres
// (un solo edificio por manzana) usan su propia lista. La ruptura de cada
// forma es la de DEFAULT_BREAKS salvo que se indique aquí.
const ARCHETYPES = {
  core: { lots: ["block", "dome", "saucer", "stepped"], tower: ["ringed"] },
  downtown: { lots: ["stepped", "block", "ringed", "twisted"], tower: ["ringed", "stepped", "twisted"] },
  midtown: { lots: ["stepped", "twisted", "crystals", "block"], tower: ["twisted", "stepped", "crystals"] },
  outskirts: { lots: ["dome", "saucer", "crystals", "block"], tower: ["dome", "saucer"] },
};
const BREAK_OVERRIDES = {};

const districtFor = (cx, cz) => {
  const ring = Math.max(Math.abs(cx), Math.abs(cz));
  if (ring < 20) return DISTRICTS.core;
  if (ring < 50) return DISTRICTS.downtown;
  if (ring < 80) return DISTRICTS.midtown;
  return DISTRICTS.outskirts;
};

const generateCity = (seed) => {
  const rand = mulberry32(seed);
  const range = (a, b) => a + rand() * (b - a);
  const pick = (arr) => arr[Math.floor(rand() * arr.length)];

  const blocks = [];
  const buildings = [];
  const props = [];
  const trees = [];

  // Generador aparte para las formas: no altera el resto de la ciudad
  const shapeRand = mulberry32(seed ^ 0x5eed);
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
    // Mantiene la secuencia aleatoria de antes (aquí se decidía el tejado)
    if (rand() < 0.35) rand();
  };

  const addProp = (type, x, z, yaw, y = SIDEWALK_HEIGHT) => {
    props.push({ id: props.length, type, x, z, y, yaw, tint: pick(NEON) });
  };

  BLOCK_SPANS.forEach(([x0, x1]) => {
    BLOCK_SPANS.forEach(([z0, z1]) => {
      const cx = (x0 + x1) / 2;
      const cz = (z0 + z1) / 2;
      const district = districtFor(cx, cz);
      const plaza = isZoneBlock(cx, cz);
      const park = !plaza && (isFixedPark(cx, cz) || rand() < district.park);
      const kind = plaza ? "plaza" : park ? "park" : "buildings";
      blocks.push({ x0, x1, z0, z1, cx, cz, kind, plaza });

      // Objetos en las aceras: cada lado que da a una calle (no al muro del mapa)
      const sides = [
        { facing: z0 > -MAP_HALF + 1, axis: "x", fixed: z0 + PROP_INSET, yaw: Math.PI },
        { facing: z1 < MAP_HALF - 1, axis: "x", fixed: z1 - PROP_INSET, yaw: 0 },
        { facing: x0 > -MAP_HALF + 1, axis: "z", fixed: x0 + PROP_INSET, yaw: -Math.PI / 2 },
        { facing: x1 < MAP_HALF - 1, axis: "z", fixed: x1 - PROP_INSET, yaw: Math.PI / 2 },
      ];
      sides.forEach((side) => {
        if (!side.facing) return;
        const start = side.axis === "x" ? x0 : z0;
        const at = (offset) =>
          side.axis === "x" ? [start + offset, side.fixed] : [side.fixed, start + offset];
        const place = (type, offset) => {
          const [px, pz] = at(offset);
          addProp(type, px, pz, side.yaw);
        };
        // Huecos a lo largo del lado: 3, 6, 9, 12, 15
        if (!plaza && rand() < 0.16) place("busStop", 9);
        else if (rand() < 0.6) place("lamp", 9);
        if (plaza) return;
        if (rand() < 0.35) place("trash", 3);
        if (rand() < 0.35) place("trash", 15);
        if (rand() < 0.3) place("bench", 6);
        if (rand() < 0.3) place("bench", 12);
      });

      const ux0 = x0 + SIDEWALK;
      const ux1 = x1 - SIDEWALK;
      const uz0 = z0 + SIDEWALK;
      const uz1 = z1 - SIDEWALK;
      const sizeX = ux1 - ux0;
      const sizeZ = uz1 - uz0;

      if (plaza) {
        // Bancos en las esquinas mirando al holograma
        [
          [1, 1],
          [1, -1],
          [-1, 1],
          [-1, -1],
        ].forEach(([sx, sz]) => {
          const bx = cx + sx * 6.4;
          const bz = cz + sz * 6.4;
          addProp("bench", bx, bz, Math.atan2(cx - bx, cz - bz), LOT_HEIGHT);
        });
        return;
      }

      if (park) {
        // Árboles alienígenas repartidos sin pisarse, y dos bancos
        const placed = [];
        for (let tries = 0; tries < 40 && placed.length < 7; tries++) {
          const tx = range(ux0 + 1.2, ux1 - 1.2);
          const tz = range(uz0 + 1.2, uz1 - 1.2);
          if (placed.some(([px, pz]) => Math.hypot(px - tx, pz - tz) < 3)) continue;
          if (Math.hypot(tx - cx, tz - cz) < 2.2) continue;
          placed.push([tx, tz]);
          trees.push({ x: tx, z: tz, height: range(2.4, 4), size: range(0.9, 1.5), glow: pick(TREE_GLOWS) });
        }
        addProp("bench", cx, cz - 1.4, Math.PI, LOT_HEIGHT);
        addProp("bench", cx, cz + 1.4, 0, LOT_HEIGHT);
        addProp("lamp", cx + 1.8, cz, Math.PI / 2, LOT_HEIGHT);
        return;
      }

      if (rand() < district.tower) {
        const w = sizeX * range(0.6, 0.85);
        const d = sizeZ * range(0.6, 0.85);
        addBuilding(cx, cz, w, d, range(district.towerLow, district.towerHigh), district, true);
        return;
      }

      const cellW = sizeX / 2;
      const cellD = sizeZ / 2;
      for (let i = 0; i < 2; i++) {
        for (let j = 0; j < 2; j++) {
          if (rand() < 0.1) continue;
          const w = (cellW - 1.2) * range(0.72, 1);
          const d = (cellD - 1.2) * range(0.72, 1);
          const x = ux0 + cellW * (i + 0.5) + range(-1, 1) * (cellW - 1.2 - w) * 0.5;
          const z = uz0 + cellD * (j + 0.5) + range(-1, 1) * (cellD - 1.2 - d) * 0.5;
          addBuilding(x, z, w, d, range(district.low, district.high), district, false);
        }
      }
    });
  });

  // Aliens: unos caminan por las aceras y otros pasean por las plazas
  const plazaHomes = [...zones.map((z) => ({ center: z.position, radius: 4.2 })), { center: HUB.position, radius: 3 }];
  const aliens = Array.from({ length: ALIEN_COUNT }, (_, i) => {
    const base = {
      id: i,
      skin: pick(ALIEN_SKINS),
      tip: pick(ANTENNA_TIPS),
      scale: range(0.85, 1.15),
      speed: range(1.1, 1.9),
    };
    if (i % 2 === 0 || i >= plazaHomes.length * 2) {
      const node = [Math.floor(rand() * ROAD_LINES.length), Math.floor(rand() * ROAD_LINES.length)];
      const lane = [rand() < 0.5 ? -ALIEN_LANE : ALIEN_LANE, rand() < 0.5 ? -ALIEN_LANE : ALIEN_LANE];
      return {
        ...base,
        mode: "road",
        node,
        lane,
        start: [ROAD_LINES[node[0]] + lane[0], ROAD_LINES[node[1]] + lane[1]],
      };
    }
    const home = plazaHomes[Math.floor(i / 2) % plazaHomes.length];
    const angle = rand() * Math.PI * 2;
    const dist = rand() * home.radius;
    return {
      ...base,
      mode: "plaza",
      home,
      start: [home.center[0] + Math.cos(angle) * dist, home.center[1] + Math.sin(angle) * dist],
    };
  });

  return { blocks, buildings, props, trees, aliens };
};

export const city = generateCity(1337);

const clampToMap = (v) => Math.max(-MAP_HALF + 2, Math.min(MAP_HALF - 2, v));

export const isBlocked = (x, z, pad = 0.5) =>
  Math.abs(x) > MAP_HALF - 1 ||
  Math.abs(z) > MAP_HALF - 1 ||
  city.buildings.some((b) => Math.abs(x - b.x) < b.w / 2 + pad && Math.abs(z - b.z) < b.d / 2 + pad);

// Punto más cercano sobre el eje de una calle
export const nearestRoadPoint = (x, z) => {
  const snap = (v) => ROAD_LINES.reduce((best, r) => (Math.abs(r - v) < Math.abs(best - v) ? r : best));
  const sx = snap(x);
  const sz = snap(z);
  return Math.abs(sx - x) < Math.abs(sz - z) ? [sx, clampToMap(z)] : [clampToMap(x), sz];
};
