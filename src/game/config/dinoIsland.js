import { SHORE_DEPTH, toScreen, toWorld, WATER_LEVEL } from "./islandShape";

// Isla de los dinosaurios: la otra dimensión, al otro lado del portal. Está lejos
// del mapa principal. Igual que la isla principal se diseña en coordenadas de
// pantalla (u derecha, v abajo; "norte" = arriba en la vista isométrica), aquí
// relativas al centro de la isla, y se pasa al mundo con `dinoWorld`.

export const DINO_CENTER = [1200, 1200];
const [CU, CV] = toScreen(DINO_CENTER[0], DINO_CENTER[1]);
export const dinoWorld = ([u, v]) => toWorld([CU + u, CV + v]);

export const DINO_SKY = "#e9a77a"; // atardecer brumoso: fondo y niebla
export const DINO_SCALE = 1.45; // tamaño de la isla respecto al diseño original
const S = DINO_SCALE;
export const DINO_BEACH = 12; // ancho de la arena
const SEABED_RUN = 26; // tramo en que el fondo baja hasta SEABED_DEPTH
const SEABED_DEPTH = 5;
export const DINO_SEA_LIMIT = DINO_BEACH + 62; // el coche no se aleja más de la orilla
export const DINO_SEA_OUTER = DINO_BEACH + SEABED_RUN + 90; // hasta dónde llega el fondo marino

const mulberry32 = (seed) => () => {
  let t = (seed += 0x6d2b79f5);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

// --- Contorno: radio polar (pantalla) con ruido fijo
export const dinoRadius = (a) =>
  S *
  (100 +
    9 * Math.cos(2 * a) +
    5 * Math.sin(3 * a + 0.4) +
    3 * Math.sin(5 * a + 1.7) +
    1.5 * Math.sin(9 * a + 0.3) +
    0.8 * Math.sin(13 * a + 2));
const MAX_RADIUS = 120 * S;
export const DINO_MAX_RADIUS = MAX_RADIUS;
export const DINO_REACH = MAX_RADIUS + DINO_SEA_OUTER + 20;

const local = (x, z) => {
  const [u, v] = toScreen(x, z);
  return [u - CU, v - CV];
};
export const dinoPolar = (x, z) => {
  const [u, v] = local(x, z);
  return [Math.atan2(v, u), Math.hypot(u, v)];
};
export const distToDino = (x, z) => Math.hypot(x - DINO_CENTER[0], z - DINO_CENTER[1]);
export const inDinoWorld = (x, z) => distToDino(x, z) < DINO_REACH;

// Distancia (positiva hacia dentro) desde el borde de la hierba
export const dinoShoreDistance = (x, z) => {
  const [a, r] = dinoPolar(x, z);
  return dinoRadius(a) - r;
};

const OUTLINE_SAMPLES = 200;
export const DINO_OUTLINE_ANGLES = Array.from({ length: OUTLINE_SAMPLES }, (_, i) => (i / OUTLINE_SAMPLES) * Math.PI * 2 - Math.PI);
export const dinoPolarPoint = (a, r) => dinoWorld([Math.cos(a) * r, Math.sin(a) * r]);
const outline = (extra) => DINO_OUTLINE_ANGLES.map((a) => dinoPolarPoint(a, dinoRadius(a) + extra));
export const DINO_LAND_OUTLINE = outline(0);
export const DINO_SHORE_OUTLINE = outline(DINO_BEACH);
export const DINO_SEABED_RUN = SEABED_RUN;

// --- Lugares (pantalla, relativos al centro)
const SOUTH = Math.PI / 2; // v positiva = abajo en pantalla
const PORTAL_SCREEN = [0, dinoRadius(SOUTH) - 9];
const VOLCANO_SCREEN = [0, -46 * S];
const MEADOW_SCREEN = [-60 * S, 8 * S];
const NEST_SCREEN = [68 * S, 14 * S];
const ANKY_SCREENS = [
  [-42 * S, 52 * S],
  [48 * S, -56 * S],
  [-88 * S, -38 * S],
  [44 * S, 64 * S],
  [84 * S, -24 * S],
  [28 * S, 16 * S],
  [-28 * S, -44 * S],
];
// Fosa del kraken: en el mar, al noreste de la pantalla
const KRAKEN_ANGLE = -0.55;
const KRAKEN_SHORE = DINO_BEACH + 40; // distancia desde el borde de la hierba

// "Norte" de la pantalla en el mundo: hacia donde mira el portal (y el coche al llegar)
const INWARD = [-Math.SQRT1_2, -Math.SQRT1_2];
export const DINO_PORTAL = dinoWorld(PORTAL_SCREEN);
export const DINO_PORTAL_YAW = Math.atan2(INWARD[0], INWARD[1]); // +z local mira hacia dentro
// A 13 del arco: más cerca, el arco taparía el coche en la vista isométrica
export const DINO_SPAWN = {
  x: DINO_PORTAL[0] + INWARD[0] * 13,
  z: DINO_PORTAL[1] + INWARD[1] * 13,
  yaw: DINO_PORTAL_YAW,
};

export const VOLCANO = { center: dinoWorld(VOLCANO_SCREEN), radius: 27, height: 22, crater: 6.5 };
export const MEADOW = { center: dinoWorld(MEADOW_SCREEN), radius: 30 };
export const NEST = { center: dinoWorld(NEST_SCREEN), radius: 11 };
// Zonas por las que deambula cada especie: más amplias que el prado y el nido
// dibujados, para que se crucen entre ellas y con los T-Rex del sendero
export const TRIKE_RANGE = { center: MEADOW.center, radius: 55 };
export const RAPTOR_RANGE = { center: NEST.center, radius: 32 };
const ANKY_ROAM = 30;
export const ANKY_HOMES = ANKY_SCREENS.map((p) => ({ center: dinoWorld(p), radius: ANKY_ROAM }));
const krakenR = dinoRadius(KRAKEN_ANGLE) + KRAKEN_SHORE;
export const KRAKEN = {
  center: dinoWorld([Math.cos(KRAKEN_ANGLE) * krakenR, Math.sin(KRAKEN_ANGLE) * krakenR]),
  radius: 22, // borde de la fosa
  depth: 34, // fondo de la fosa
  reach: 28, // hasta dónde llegan sus tentáculos (desde el centro)
};
const CLEARING = { center: dinoWorld([PORTAL_SCREEN[0], PORTAL_SCREEN[1] - 6]), radius: 15 };

// --- Sendero: bucle alrededor del volcán (lo patrulla el T-Rex) y un ramal desde el portal
const TRAIL_SAMPLES = 72;
export const TRAIL = Array.from({ length: TRAIL_SAMPLES }, (_, i) => {
  const t = (i / TRAIL_SAMPLES) * Math.PI * 2;
  return dinoWorld([
    VOLCANO_SCREEN[0] + S * (50 * Math.cos(t) + 5 * Math.sin(3 * t)),
    VOLCANO_SCREEN[1] + S * (6 + 38 * Math.sin(t) + 4 * Math.cos(2 * t)),
  ]);
});
const TRAIL_SOUTH_V = VOLCANO_SCREEN[1] + S * (6 + 38 - 4); // punto sur del bucle (t = π/2)
export const SPUR = Array.from({ length: 16 }, (_, i) => {
  const k = i / 15;
  const v = PORTAL_SCREEN[1] - 10 + k * (TRAIL_SOUTH_V + 1 - (PORTAL_SCREEN[1] - 10));
  return dinoWorld([Math.sin(k * Math.PI) * 6, v]);
});
export const TRAIL_HALF = 2.4;

const distToSegment = (px, pz, [ax, az], [bx, bz]) => {
  const dx = bx - ax;
  const dz = bz - az;
  const len2 = dx * dx + dz * dz || 1;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / len2));
  return Math.hypot(px - ax - dx * t, pz - az - dz * t);
};
const distToPolyline = (x, z, pts, closed) => {
  let best = Infinity;
  const n = pts.length;
  for (let i = 0; i < (closed ? n : n - 1); i++) best = Math.min(best, distToSegment(x, z, pts[i], pts[(i + 1) % n]));
  return best;
};
export const distToTrail = (x, z) => Math.min(distToPolyline(x, z, TRAIL, true), distToPolyline(x, z, SPUR, false));

// Índice del punto del sendero más cercano
export const nearestTrailIndex = (x, z) => {
  let best = 0;
  let bestD = Infinity;
  TRAIL.forEach(([px, pz], i) => {
    const d = (px - x) ** 2 + (pz - z) ** 2;
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  });
  return best;
};

// --- Alturas
const smoothstep = (a, b, t) => {
  const k = Math.max(0, Math.min(1, (t - a) / (b - a)));
  return k * k * (3 - 2 * k);
};
const distTo = (place, x, z) => Math.hypot(x - place.center[0], z - place.center[1]);
const near = (place, x, z, fade = 8) => 1 - smoothstep(place.radius, place.radius + fade, distTo(place, x, z));
const inside = (place, x, z, pad = 0) => distTo(place, x, z) < place.radius + pad;

// Colinas suaves (≤ 2): se aplanan en la orilla, el claro del portal, el prado y el nido
const hills = (x, z) => {
  const [u, v] = local(x, z);
  const h = 0.9 + 0.7 * Math.sin(u * 0.055 + 0.8) * Math.cos(v * 0.048 + 0.3) + 0.45 * Math.sin((u + v) * 0.09 + 2.1);
  const flat = Math.max(near(CLEARING, x, z), near(MEADOW, x, z, 10), near(NEST, x, z));
  return Math.max(0, Math.min(2, h)) * (1 - flat);
};

// Barrancos secos: cauces hundidos entre dos lomas que bajan hasta la playa y
// siguen en el mar como cañones. Fuera del bucle del sendero, del nido y del portal.
const RAVINES = [
  [
    [-62, -28],
    [-70, -48],
    [-84, -62],
    [-96, -76],
  ],
  [
    [38, 22],
    [44, 44],
    [54, 64],
    [66, 88],
  ],
].map((pts) => pts.map(([u, v]) => dinoWorld([u * S, v * S])));
export const DINO_RAVINE_HALF = 6.5; // medio ancho del cauce
const RAVINE_HALF = DINO_RAVINE_HALF;
const RAVINE_BED = 0.05; // altura del fondo (seco: por encima del agua)
const RAVINE_BANK = 4; // altura de las lomas que lo encajonan
export const distToRavine = (x, z) => Math.min(...RAVINES.map((pts) => distToPolyline(x, z, pts, false)));
const ravine = (x, z, h, s) => {
  const d = distToRavine(x, z);
  if (d > RAVINE_HALF + 12) return h;
  const inland = smoothstep(2, 24, s);
  // Lomas a los lados del cauce (paredes empinadas por dentro, ladera suave por
  // fuera) y el cauce hundido
  const bank = smoothstep(RAVINE_HALF * 0.7, RAVINE_HALF + 1.5, d) * (1 - smoothstep(RAVINE_HALF + 2.5, RAVINE_HALF + 12, d));
  const cut = 1 - smoothstep(RAVINE_HALF * 0.45, RAVINE_HALF, d);
  const raised = h + bank * RAVINE_BANK * inland;
  return raised + (RAVINE_BED - raised) * cut;
};

// Suelo de la isla (null = agua profunda)
export const dinoGround = (x, z) => {
  const s = dinoShoreDistance(x, z);
  if (s >= 0) return ravine(x, z, hills(x, z) * smoothstep(0, 14, s), s);
  if (s > -DINO_BEACH) return (s / DINO_BEACH) * SHORE_DEPTH;
  return null;
};

// Cañones submarinos: siguen a los barrancos mar adentro (y uno más al oeste);
// se ensanchan y se hacen más hondos al alejarse de la orilla
const CANYONS = [
  ...RAVINES.map((pts) => {
    const [u, v] = local(...pts[pts.length - 1]);
    return Math.atan2(v, u);
  }),
  2.75,
];
const CANYON_MAX = 16;
const angleGap = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
const canyonFloor = (x, z, sea, beyond) => {
  if (beyond < -4) return sea;
  const [a, r] = dinoPolar(x, z);
  let floor = sea;
  CANYONS.forEach((ac) => {
    const across = angleGap(a, ac) * r;
    const half = 7 + beyond * 0.08;
    if (across > half) return;
    const f = (1 - smoothstep(half * 0.35, half, across)) * smoothstep(-4, 10, beyond);
    const bottom = -Math.min(CANYON_MAX, 6 + beyond * 0.16);
    floor = Math.min(floor, sea + (bottom - sea) * f);
  });
  return floor;
};

// Fondo bajo el agua (siempre devuelve una altura)
const distToKraken = (x, z) => Math.hypot(x - KRAKEN.center[0], z - KRAKEN.center[1]);
const DROP_OFF = 7; // el talud: más allá de la plataforma el fondo baja otro tanto
export const dinoFloor = (x, z) => {
  const h = dinoGround(x, z);
  if (h !== null) return h;
  const beyond = -dinoShoreDistance(x, z) - DINO_BEACH;
  const shelf = Math.max(-SEABED_DEPTH, -SHORE_DEPTH - (beyond / SEABED_RUN) * (SEABED_DEPTH - SHORE_DEPTH));
  const sea = canyonFloor(x, z, shelf - DROP_OFF * smoothstep(SEABED_RUN + 18, SEABED_RUN + 52, beyond), beyond);
  // Fosa del kraken: paredes empinadas que bajan a la oscuridad
  const pit = 1 - smoothstep(KRAKEN.radius * 0.35, KRAKEN.radius, distToKraken(x, z));
  return Math.min(sea, sea + (-KRAKEN.depth - sea) * pit);
};

// Hasta dónde baja el coche en modo submarino: en aguas hondas (cañones, talud,
// fosa) puede bajar más que en la plataforma
export const DINO_DIVE_DEPTH = -6.5;
export const dinoDiveLimit = (floor, shallowLimit) =>
  shallowLimit + (DINO_DIVE_DEPTH - shallowLimit) * smoothstep(-4.5, -8, floor);

// Altura a la que caminan los dinosaurios (en el agua, el fondo)
export const dinoY = (x, z) => dinoFloor(x, z);
export const isDinoDry = (x, z, margin = 0) => {
  const h = dinoGround(x, z);
  return h !== null && h > WATER_LEVEL + 0.3 && dinoShoreDistance(x, z) > -DINO_BEACH * 0.4 + margin;
};

const inVolcano = (x, z, pad = 0) => Math.hypot(x - VOLCANO.center[0], z - VOLCANO.center[1]) < VOLCANO.radius + pad;

// --- Contenido con semilla: árboles, cícadas, helechos y rocas
const generate = (seed) => {
  const rand = mulberry32(seed);
  const all = [];
  const free = (x, z, r) => all.every((o) => Math.hypot(o.x - x, o.z - z) > o.r + r);
  const keepOut = (x, z, pad) =>
    inVolcano(x, z, pad + 2) ||
    distToTrail(x, z) < TRAIL_HALF + pad ||
    inside(CLEARING, x, z) ||
    inside(NEST, x, z, pad + 2);
  const randomLand = (minShore) => {
    for (let i = 0; i < 40; i++) {
      const a = rand() * Math.PI * 2;
      const r = Math.sqrt(rand()) * MAX_RADIUS;
      const [x, z] = dinoPolarPoint(a, r);
      if (dinoShoreDistance(x, z) > minShore) return [x, z];
    }
    return null;
  };

  const conifers = [];
  for (let i = 0; conifers.length < 130 && i < 6000; i++) {
    const p = randomLand(7);
    if (!p) continue;
    const [x, z] = p;
    if (keepOut(x, z, 2.5) || inside(MEADOW, x, z) || !free(x, z, 3)) continue;
    const t = { x, z, r: 1.2, height: 6 + rand() * 4, size: 1.6 + rand() * 0.8, yaw: rand() * 6.28, tone: rand() };
    conifers.push(t);
    all.push(t);
  }

  const cycads = [];
  for (let i = 0; cycads.length < 95 && i < 6000; i++) {
    const p = randomLand(2);
    if (!p) continue;
    const [x, z] = p;
    if (keepOut(x, z, 1.5) || !free(x, z, 2.2)) continue;
    // En el prado solo algunas, en el borde
    if (inside(MEADOW, x, z) && rand() < 0.85) continue;
    const c = { x, z, r: 1, height: 1.4 + rand() * 1.8, yaw: rand() * 6.28, tone: rand() };
    cycads.push(c);
    all.push(c);
  }

  const boulders = [];
  for (let i = 0; boulders.length < 28 && i < 4000; i++) {
    const p = randomLand(4);
    if (!p) continue;
    const [x, z] = p;
    if (keepOut(x, z, 2) || inside(MEADOW, x, z) || !free(x, z, 2.5)) continue;
    const b = { x, z, r: 1.6, size: 1.1 + rand() * 0.9, yaw: rand() * 6.28 };
    boulders.push(b);
    all.push(b);
  }
  // Rocas del nido de los raptores (sin collider)
  const nestRocks = Array.from({ length: 9 }, (_, i) => {
    const a = (i / 9) * Math.PI * 2 + rand() * 0.4;
    const r = NEST.radius + 1 + rand() * 1.5;
    return { x: NEST.center[0] + Math.cos(a) * r, z: NEST.center[1] + Math.sin(a) * r, size: 0.6 + rand() * 0.7, yaw: rand() * 6.28 };
  });

  const ferns = [];
  for (let i = 0; ferns.length < 480 && i < 8000; i++) {
    const p = randomLand(-2);
    if (!p) continue;
    const [x, z] = p;
    if (inVolcano(x, z, 1) || distToTrail(x, z) < TRAIL_HALF + 0.3 || inside(CLEARING, x, z, -3)) continue;
    ferns.push({ x, z, size: 0.7 + rand() * 0.9, yaw: rand() * 6.28, tone: rand() });
  }

  return { conifers, cycads, boulders, nestRocks, ferns };
};

export const dinoContent = generate(65);

// --- Dinosaurios
const around = (place, k, n, spread = 0.6) => {
  const a = (k / n) * Math.PI * 2;
  return [place.center[0] + Math.cos(a) * place.radius * spread, place.center[1] + Math.sin(a) * place.radius * spread];
};

// Dos T-Rex: el segundo empieza en el lado opuesto del sendero y lo recorre al revés
export const TREXES = [
  { id: 0, startIdx: 0, dir: 1 },
  { id: 1, startIdx: TRAIL_SAMPLES / 2, dir: -1 },
];
const TRIKE_COUNT = 10;
const RAPTOR_COUNT = 8;
export const TRIKES = Array.from({ length: TRIKE_COUNT }, (_, k) => ({
  id: k,
  home: TRIKE_RANGE,
  start: around(TRIKE_RANGE, k, TRIKE_COUNT, 0.4),
  scale: 1,
}));
export const RAPTORS = Array.from({ length: RAPTOR_COUNT }, (_, k) => ({
  id: k,
  home: RAPTOR_RANGE,
  start: around(RAPTOR_RANGE, k, RAPTOR_COUNT, 0.4),
  slot: k,
}));
// En calidad baja se dibujan menos (los primeros de cada lista)
export const LOW_QUALITY_DINOS = { trikes: 7, raptors: 5, ankys: 5 }; // lo que había antes
export const ANKYS = ANKY_HOMES.map((home, k) => ({ id: k, home, start: home.center }));
export const PTEROS = [
  { center: VOLCANO.center, radius: 32, height: 19, speed: 0.3, phase: 0 },
  { center: VOLCANO.center, radius: 42, height: 22, speed: -0.24, phase: 2 },
  { center: DINO_CENTER, radius: 104, height: 15, speed: 0.1, phase: 1 },
  { center: DINO_CENTER, radius: 86, height: 18, speed: -0.12, phase: 4 },
  { center: MEADOW.center, radius: 26, height: 14, speed: 0.36, phase: 3 },
  { center: NEST.center, radius: 24, height: 13, speed: -0.33, phase: 5 },
  { center: DINO_CENTER, radius: 64, height: 20, speed: 0.15, phase: 2.5 },
  { center: TRIKE_RANGE.center, radius: 48, height: 17, speed: -0.2, phase: 0.7 },
  { center: VOLCANO.center, radius: 56, height: 24, speed: 0.18, phase: 4.4 },
];

// --- Mar de la isla: fondo (rocas, esponjas, abanicos, algas), animales y la fosa del kraken
// Punto del mar a distancia `d` del borde de la hierba en el ángulo polar `a`
export const dinoSeaPoint = (a, d) => dinoPolarPoint(a, dinoRadius(a) + d);
export const DINO_CORAL_COLORS = ["#ff8a5c", "#ffcf6b", "#c86bff", "#5ce1ff", "#ff5c8a", "#9dff6b"];
export const DINO_FISH_COLORS = ["#ffd36b", "#7df9ff", "#ff9a5c", "#c6ff4d", "#ff7ab8"];

const generateSea = (seed) => {
  const rand = mulberry32(seed);
  const range = (a, b) => a + rand() * (b - a);
  const pick = (arr) => arr[Math.floor(rand() * arr.length)];
  // Punto libre del fondo entre dMin y dMax de la hierba (fuera de la fosa)
  const seaSpot = (dMin, dMax, pitPad = 4) => {
    for (let k = 0; k < 30; k++) {
      const a = rand() * Math.PI * 2;
      const [x, z] = dinoSeaPoint(a, range(dMin, dMax));
      if (distToKraken(x, z) > KRAKEN.radius + pitPad) return { x, z, y: dinoFloor(x, z) };
    }
    return null;
  };
  const spots = (count, make) => Array.from({ length: count }, make).filter(Boolean);

  const rocks = spots(150, () => seaSpot(DINO_BEACH - 2, DINO_SEA_LIMIT + 20, 0)).map((s) => ({
    ...s,
    size: range(0.5, 2),
    yaw: rand() * Math.PI * 2,
    tilt: range(-0.3, 0.3),
  }));
  const corals = spots(140, () => seaSpot(DINO_BEACH + 3, DINO_SEA_LIMIT + 10)).map((s) => ({
    ...s,
    kind: rand() < 0.55 ? "sponge" : "fan",
    size: range(0.7, 1.5),
    yaw: rand() * Math.PI * 2,
    color: pick(DINO_CORAL_COLORS),
  }));
  // Algas gigantes: tan altas como deje el agua por encima
  const kelp = spots(200, () => seaSpot(DINO_BEACH + 6, DINO_SEA_LIMIT + 10)).map((s) => ({
    ...s,
    height: Math.max(0.8, Math.min(range(1.8, 4), WATER_LEVEL - 0.3 - s.y)),
    yaw: rand() * Math.PI * 2,
  }));

  // Rutas de los animales: rodean la isla a distancia `d` de la hierba
  const schools = Array.from({ length: 14 }, (_, i) => ({
    a0: (i / 14) * Math.PI * 2 + range(-0.2, 0.2),
    d: range(DINO_BEACH + 8, DINO_SEA_LIMIT - 4),
    y: range(-2.6, -1.4),
    speed: range(2.2, 3.6) * (i % 2 ? 1 : -1),
    color: pick(DINO_FISH_COLORS),
    fish: Array.from({ length: 12 }, () => ({
      ox: range(-1.4, 1.4),
      oy: range(-0.4, 0.4),
      oz: range(-2, 2),
      phase: rand() * Math.PI * 2,
      scale: range(0.7, 1.15),
    })),
  }));
  const ammonites = Array.from({ length: 16 }, (_, i) => ({
    a0: (i / 16) * Math.PI * 2 + range(-0.3, 0.3),
    d: range(DINO_BEACH + 10, DINO_SEA_LIMIT),
    y: range(-3.6, -2.2),
    speed: range(0.8, 1.6) * (i % 2 ? -1 : 1),
    size: range(0.5, 1),
    phase: rand() * Math.PI * 2,
    color: pick(["#e9c48a", "#d98a5c", "#f2dfb4", "#b88a6a"]),
  }));
  // Plesiosaurios: nadan bajo la superficie y a ratos sacan el cuello del agua
  const plesios = Array.from({ length: 3 }, (_, i) => ({
    a0: (i / 3) * Math.PI * 2 + 0.8,
    d: range(DINO_BEACH + 22, DINO_SEA_LIMIT - 8),
    speed: range(3.2, 4.2) * (i % 2 ? -1 : 1),
    period: range(9, 14),
    offset: rand() * 10,
  }));
  // Puntos de luz alrededor y dentro de la fosa (bioluminiscencia)
  const glows = Array.from({ length: 40 }, (_, i) => {
    const a = (i / 40) * Math.PI * 2 + range(-0.1, 0.1);
    const r = KRAKEN.radius * range(0.3, 1.15);
    const x = KRAKEN.center[0] + Math.cos(a) * r;
    const z = KRAKEN.center[1] + Math.sin(a) * r;
    return { x, z, y: dinoFloor(x, z) + 0.2, size: range(0.15, 0.4), phase: rand() * Math.PI * 2 };
  });

  return { rocks, corals, kelp, schools, ammonites, plesios, glows };
};

// Matas de algas cerca de la orilla, con su propia semilla (no mueve el resto
// del mar). Solo donde hay al menos 0.5 de agua y fuera de la fosa del kraken.
const generateSeaweed = (seed) => {
  const rand = mulberry32(seed);
  const range = (a, b) => a + rand() * (b - a);
  const list = [];
  for (let n = 0; n < 420 && list.length < 300; n++) {
    const a = rand() * Math.PI * 2;
    const [x, z] = dinoSeaPoint(a, range(DINO_BEACH - 2, DINO_BEACH + 18));
    if (distToKraken(x, z) < KRAKEN.radius + 3) continue;
    const y = dinoFloor(x, z);
    const room = WATER_LEVEL - y - 0.1;
    if (room < 0.5) continue;
    list.push({ x, z, y, height: Math.max(0.5, Math.min(range(1.2, 2.8), room)), width: range(0.85, 1.3), flip: rand() < 0.5 });
  }
  return list;
};

export const dinoSea = { ...generateSea(1998), seaweed: generateSeaweed(7777) };
