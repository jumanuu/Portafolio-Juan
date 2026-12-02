// Geometría de la isla: contorno, foso de Skills y carreteras.
//
// Todo se define en coordenadas de PANTALLA (u hacia la derecha, v hacia abajo
// en la vista isométrica) y se pasa al mundo con toWorld. La cámara mira desde
// (+x, +y, +z), así que "arriba" en pantalla es (−x, −z) y "derecha" es (+x, −z).
// De esta forma el mapa se ve igual que la imagen guía.
const S = Math.SQRT1_2;
export const toWorld = ([u, v]) => [(u + v) * S, (v - u) * S];
export const toScreen = (x, z) => [(x - z) * S, (x + z) * S];

export const ROAD_HALF_WIDTH = 4.5;
export const SIDEWALK_WIDTH = 2.2;
export const BEACH_WIDTH = 12;
export const SHORE_DEPTH = 1.2; // la arena baja hasta esta profundidad en la orilla
export const WATER_LEVEL = -0.6;
export const MOAT_INNER = 15;
export const MOAT_OUTER = 21;
export const PLAZA_RADIUS = 9;

// Centro de cada sección (pantalla)
export const SECTION_SCREEN = {
  inicio: [0, 58],
  megaguay: [-72, 18],
  skills: [0, 0],
  freelance: [47, -55],
  education: [76, 36],
  contact: [102, -8],
  feedback: [-40, 52],
};
export const SECTION_POSITIONS = Object.fromEntries(
  Object.entries(SECTION_SCREEN).map(([id, p]) => [id, toWorld(p)])
);
export const SKILLS_CENTER = SECTION_POSITIONS.skills;
export const LIGHTHOUSE = toWorld([116, -10]);

// ---------------------------------------------------------------------------
// Contorno: radio polar (en pantalla) con ruido de semilla fija, más ancho que
// alto, y una península a la derecha para el faro.
const OUTLINE_CENTER = [2, 2];
const PENINSULA_ANGLE = Math.atan2(-10 - OUTLINE_CENTER[1], 116 - OUTLINE_CENTER[0]);

const angleDiff = (a, b) => {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
};

export const landRadius = (a) =>
  94 +
  12 * Math.cos(2 * a) +
  4 * Math.sin(3 * a + 0.7) +
  3 * Math.sin(5 * a + 2.1) +
  1.6 * Math.sin(9 * a + 0.4) +
  0.8 * Math.sin(14 * a + 1.3) +
  26 * Math.exp(-((angleDiff(a, PENINSULA_ANGLE) / 0.2) ** 2));

// Ángulo y distancia polar de un punto del mundo respecto al centro de la isla
export const islandPolar = (x, z) => {
  const [u, v] = toScreen(x, z);
  const du = u - OUTLINE_CENTER[0];
  const dv = v - OUTLINE_CENTER[1];
  return [Math.atan2(dv, du), Math.hypot(du, dv)];
};

// Punto del mundo a un ángulo y radio polar dados
export const fromPolar = (a, r) =>
  toWorld([OUTLINE_CENTER[0] + Math.cos(a) * r, OUTLINE_CENTER[1] + Math.sin(a) * r]);

const OUTLINE_SAMPLES = 220;
const outline = (extra) =>
  Array.from({ length: OUTLINE_SAMPLES }, (_, i) => {
    const a = (i / OUTLINE_SAMPLES) * Math.PI * 2 - Math.PI;
    return fromPolar(a, landRadius(a) + extra);
  });
export const LAND_OUTLINE = outline(0); // borde de la hierba
export const SHORE_OUTLINE = outline(BEACH_WIDTH); // borde exterior de la arena
export const OUTLINE_ANGLES = Array.from(
  { length: OUTLINE_SAMPLES },
  (_, i) => (i / OUTLINE_SAMPLES) * Math.PI * 2 - Math.PI
);

// Distancia (positiva hacia dentro) desde el borde de la hierba
export const shoreDistance = (x, z) => {
  const [a, r] = islandPolar(x, z);
  return landRadius(a) - r;
};

// ---------------------------------------------------------------------------
// Carreteras: Catmull-Rom sobre puntos de control (pantalla) muestreada como
// polilínea en el mundo.
const ROAD_DEFS = [
  {
    id: "main",
    closed: true,
    // Inicio → MegaGuay → Skills → Freelance → Contacto → Educación → Inicio
    points: [
      [0, 46],
      [-28, 44],
      [-52, 34],
      [-60, 15],
      [-57, -6],
      [-49, -26],
      [-36, -38],
      [-17, -17],
      [0, -11.5],
      [17, -17],
      [28, -32],
      [42, -42],
      [60, -40],
      [78, -26],
      [89, -12],
      [87, 6],
      [78, 22],
      [56, 34],
      [28, 43],
    ],
  },
  {
    id: "secondary",
    closed: false,
    // Inicio ↔ Skills, cruzando el foso por el sur
    points: [
      [0, 46],
      [3, 32],
      [8, 18],
      [13, 4],
      [17, -17],
    ],
  },
];

const SAMPLE_STEP = 1.2;

const catmullRom = (p0, p1, p2, p3, t) => {
  const t2 = t * t;
  const t3 = t2 * t;
  return [0, 1].map(
    (k) =>
      0.5 *
      (2 * p1[k] +
        (-p0[k] + p2[k]) * t +
        (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t2 +
        (-p0[k] + 3 * p1[k] - 3 * p2[k] + p3[k]) * t3)
  );
};

const sampleRoad = ({ points, closed }) => {
  const pts = points.map(toWorld);
  const n = pts.length;
  const get = (i) => (closed ? pts[(i + n) % n] : pts[Math.max(0, Math.min(n - 1, i))]);
  const out = [];
  const segments = closed ? n : n - 1;
  for (let i = 0; i < segments; i++) {
    const p0 = get(i - 1);
    const p1 = get(i);
    const p2 = get(i + 1);
    const p3 = get(i + 2);
    const steps = Math.max(2, Math.ceil(Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) / SAMPLE_STEP));
    for (let s = 0; s < steps; s++) out.push(catmullRom(p0, p1, p2, p3, s / steps));
  }
  if (!closed) out.push(pts[n - 1]);
  return out;
};

export const ROADS = ROAD_DEFS.map((def) => {
  const points = sampleRoad(def);
  // Tangente y normal (a la izquierda) en cada punto
  const n = points.length;
  const frames = points.map((p, i) => {
    const prev = def.closed ? points[(i - 1 + n) % n] : points[Math.max(0, i - 1)];
    const next = def.closed ? points[(i + 1) % n] : points[Math.min(n - 1, i + 1)];
    let tx = next[0] - prev[0];
    let tz = next[1] - prev[1];
    const len = Math.hypot(tx, tz) || 1;
    tx /= len;
    tz /= len;
    return { tx, tz, nx: -tz, nz: tx };
  });
  return { id: def.id, closed: def.closed, points, frames };
});

// Punto más cercano sobre el eje de cualquier carretera
export const nearestOnRoads = (x, z) => {
  let best = { dist: Infinity, x: 0, z: 0, road: 0, index: 0, tx: 1, tz: 0 };
  ROADS.forEach((road, r) => {
    const pts = road.points;
    const count = road.closed ? pts.length : pts.length - 1;
    for (let i = 0; i < count; i++) {
      const a = pts[i];
      const b = pts[(i + 1) % pts.length];
      const dx = b[0] - a[0];
      const dz = b[1] - a[1];
      const len2 = dx * dx + dz * dz || 1;
      const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / len2));
      const px = a[0] + dx * t;
      const pz = a[1] + dz * t;
      const d = Math.hypot(x - px, z - pz);
      if (d < best.dist) {
        const len = Math.sqrt(len2);
        best = { dist: d, x: px, z: pz, road: r, index: i, tx: dx / len, tz: dz / len };
      }
    }
  });
  return best;
};

export const distToRoad = (x, z) => nearestOnRoads(x, z).dist;

// Ancho de la carretera con sus aceras (desde el eje)
export const ROAD_OUTER = ROAD_HALF_WIDTH + SIDEWALK_WIDTH;
// Fuera del asfalto y las aceras: las líneas y anillos del suelo (plazas, foso,
// zonas) se cortan donde pasa una carretera para no dibujarse encima
export const offRoad = (x, z, pad = 0.3) => distToRoad(x, z) > ROAD_OUTER + pad;

export const nearestRoadPoint = (x, z) => {
  const p = nearestOnRoads(x, z);
  return [p.x, p.z];
};

// ---------------------------------------------------------------------------
// Tierra y agua
export const distToSkills = (x, z) => Math.hypot(x - SKILLS_CENTER[0], z - SKILLS_CENTER[1]);
export const inMoat = (x, z) => {
  const d = distToSkills(x, z);
  return d > MOAT_INNER && d < MOAT_OUTER;
};
export const onBridge = (x, z) => inMoat(x, z) && distToRoad(x, z) < ROAD_HALF_WIDTH + SIDEWALK_WIDTH;

// ---------------------------------------------------------------------------
// Micro isla del portal: al final del muelle (que sale de la isla cerca de
// Educación), con una meseta de roca donde está el arco y una escalera que sube
// desde el muelle. Coordenadas de mundo.
export const PIER_ANGLE = 0.72; // ángulo polar (pantalla) donde nace el muelle
export const PIER_LENGTH = 28;
export const PIER_WIDTH = 5.6; // ancho del muelle (cubierta y collider en world/Water.jsx)
export const MICRO_BEACH = 5; // ancho de la orilla de la micro isla
export const PLATEAU_R = 6; // radio de la meseta
export const PLATEAU_H = 2.4; // altura de la meseta
export const RAMP_LEN = 5.5; // largo de la escalera
export const RAMP_HALF = 1.9; // medio ancho de la escalera
const MICRO_SEABED_RUN = 8; // de -SHORE_DEPTH a -SEABED_DEPTH fuera de su orilla

// Dirección hacia el mar (en el mundo, unitaria) para un ángulo polar de pantalla
export const outward = (a) => {
  const [x0, z0] = fromPolar(a, 0);
  const [x1, z1] = fromPolar(a, 1);
  return [x1 - x0, z1 - z0];
};

export const PIER_START = fromPolar(PIER_ANGLE, landRadius(PIER_ANGLE) - 1);
export const PIER_DIR = outward(PIER_ANGLE);

// Radio de la hierba de la micro isla según el ángulo (mundo) alrededor de su centro
export const microRadius = (a) => 10.5 + 0.8 * Math.sin(3 * a + 1) + 0.5 * Math.sin(5 * a + 2) + 0.3 * Math.sin(8 * a);

// El centro queda de forma que el muelle termina 1 unidad dentro de su hierba
const TOWARD_MAIN = Math.atan2(-PIER_DIR[1], -PIER_DIR[0]);
export const MICRO_CENTER = [
  PIER_START[0] + PIER_DIR[0] * (PIER_LENGTH - 1 + microRadius(TOWARD_MAIN)),
  PIER_START[1] + PIER_DIR[1] * (PIER_LENGTH - 1 + microRadius(TOWARD_MAIN)),
];
// Meseta un poco más allá del centro; la escalera baja hacia el muelle
export const PLATEAU_CENTER = [MICRO_CENTER[0] + PIER_DIR[0] * 1.5, MICRO_CENTER[1] + PIER_DIR[1] * 1.5];
// Hasta aquí llega la influencia de la micro isla (orilla + bajada del fondo)
export const MICRO_REACH = 12.1 + MICRO_BEACH + MICRO_SEABED_RUN; // 12.1: radio máximo de microRadius

const MICRO_SAMPLES = 96;
const microOutline = (extra) =>
  Array.from({ length: MICRO_SAMPLES }, (_, i) => {
    const a = (i / MICRO_SAMPLES) * Math.PI * 2 - Math.PI;
    const r = microRadius(a) + extra;
    return [MICRO_CENTER[0] + Math.cos(a) * r, MICRO_CENTER[1] + Math.sin(a) * r];
  });
export const MICRO_LAND_OUTLINE = microOutline(0);
export const MICRO_SHORE_OUTLINE = microOutline(MICRO_BEACH);
export const MICRO_SEABED_OUTLINE = microOutline(MICRO_BEACH + MICRO_SEABED_RUN);

export const distToMicro = (x, z) => Math.hypot(x - MICRO_CENTER[0], z - MICRO_CENTER[1]);

// Distancia (positiva hacia dentro) desde el borde de la hierba de la micro isla
export const microShoreDistance = (x, z) =>
  microRadius(Math.atan2(z - MICRO_CENTER[1], x - MICRO_CENTER[0])) - distToMicro(x, z);

// Coordenadas respecto a la meseta: `along` hacia el muelle, `across` de lado
export const plateauLocal = (x, z) => {
  const dx = x - PLATEAU_CENTER[0];
  const dz = z - PLATEAU_CENTER[1];
  return { along: -(dx * PIER_DIR[0] + dz * PIER_DIR[1]), across: dx * -PIER_DIR[1] + dz * PIER_DIR[0], dist: Math.hypot(dx, dz) };
};

// Altura de la meseta o de la escalera; null fuera de ellas
export const plateauHeight = (x, z) => {
  const { along, across, dist } = plateauLocal(x, z);
  if (dist <= PLATEAU_R) return PLATEAU_H;
  if (Math.abs(across) < RAMP_HALF && along > 0 && along < PLATEAU_R + RAMP_LEN) {
    return PLATEAU_H * Math.min(1, 1 - (along - PLATEAU_R) / RAMP_LEN);
  }
  return null;
};

const microGround = (x, z) => {
  if (distToMicro(x, z) > MICRO_REACH) return null;
  const s = microShoreDistance(x, z);
  if (s >= 0) return plateauHeight(x, z) ?? 0;
  if (s > -MICRO_BEACH) return (s / MICRO_BEACH) * SHORE_DEPTH;
  return null;
};

// Fondo alrededor de la micro isla (solo cerca de ella; si no, null)
const microFloor = (x, z) => {
  if (distToMicro(x, z) > MICRO_REACH) return null;
  const h = microGround(x, z);
  if (h !== null) return h;
  const beyond = -microShoreDistance(x, z) - MICRO_BEACH;
  return Math.max(-SEABED_DEPTH, -SHORE_DEPTH - (beyond / MICRO_SEABED_RUN) * (SEABED_DEPTH - SHORE_DEPTH));
};

const higher = (a, b) => (a === null ? b : b === null ? a : Math.max(a, b));

// Altura del suelo de la isla principal (null = agua profunda o foso)
const mainGround = (x, z) => {
  if (inMoat(x, z) && !onBridge(x, z)) return null;
  const s = shoreDistance(x, z);
  if (s >= 0) return 0;
  if (s > -BEACH_WIDTH) return (s / BEACH_WIDTH) * SHORE_DEPTH;
  return null;
};

// Altura del suelo (null = no hay suelo: agua profunda o foso). Incluye la micro isla.
export const groundHeight = (x, z) => higher(mainGround(x, z), microGround(x, z));

// Tierra firme y seca, con un margen opcional hacia dentro
export const isDryLand = (x, z, margin = 0) => {
  if (inMoat(x, z) && !onBridge(x, z)) return false;
  const d = distToSkills(x, z);
  if (margin > 0 && d > MOAT_INNER - margin && d < MOAT_OUTER + margin && !onBridge(x, z)) return false;
  const h = groundHeight(x, z);
  return h !== null && h > WATER_LEVEL + 0.25 && shoreDistance(x, z) > -BEACH_WIDTH * 0.45 + margin;
};

export const isWater = (x, z) => {
  const h = groundHeight(x, z);
  return h === null || h < WATER_LEVEL;
};

export const isGrass = (x, z) => shoreDistance(x, z) >= 0 && !inMoat(x, z);

// Fondo bajo el agua: la arena de la orilla baja hasta -SHORE_DEPTH y luego el
// fondo marino hasta -SEABED_DEPTH (como dibuja Ground.jsx); el foso es más hondo
export const SEABED_DEPTH = 4;
export const MOAT_FLOOR = -3;
// Profundidad máxima a la que baja el coche en modo submarino
export const SUB_DEPTH = -1.9;
export const ISLAND_CENTER = toWorld(OUTLINE_CENTER);
export const floorHeight = (x, z) => {
  const h = groundHeight(x, z);
  if (h !== null) return h;
  if (inMoat(x, z)) return MOAT_FLOOR;
  const beyond = -shoreDistance(x, z) - BEACH_WIDTH;
  const main = Math.max(-SEABED_DEPTH, -SHORE_DEPTH - (beyond / (1.4 * BEACH_WIDTH)) * (SEABED_DEPTH - SHORE_DEPTH));
  return higher(main, microFloor(x, z));
};
