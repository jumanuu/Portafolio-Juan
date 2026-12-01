import { city } from "./cityLayout";
import {
  distToMicro,
  distToRoad,
  distToSkills,
  floorHeight,
  fromPolar,
  landRadius,
  MICRO_BEACH,
  MICRO_CENTER,
  microRadius,
  MOAT_FLOOR,
  MOAT_INNER,
  MOAT_OUTER,
  SKILLS_CENTER,
  WATER_LEVEL,
} from "./islandShape";

// Contenido del mar con semilla: rocas, corales y algas en el fondo, y las
// rutas de los animales. `d` es la distancia a la orilla (hacia fuera).

const mulberry32 = (seed) => () => {
  let t = (seed += 0x6d2b79f5);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

// Punto del mar a distancia `d` de la orilla en el ángulo polar `a`
export const seaPoint = (a, d) => fromPolar(a, landRadius(a) + d);

// Punto del foso a radio `r` del centro de Skills
export const moatPoint = (a, r) => [SKILLS_CENTER[0] + Math.cos(a) * r, SKILLS_CENTER[1] + Math.sin(a) * r];

// La micro isla del portal: nada del fondo dentro de este radio, y las rutas de
// los animales la rodean
const MICRO_CLEAR = 12.1 + MICRO_BEACH + 2;
const nearMicro = (x, z, pad) => distToMicro(x, z) < MICRO_CLEAR + pad;
export const avoidMicro = ([x, z]) => {
  const d = distToMicro(x, z);
  if (d >= MICRO_CLEAR) return [x, z];
  const k = MICRO_CLEAR / (d || 1);
  return [MICRO_CENTER[0] + (x - MICRO_CENTER[0]) * k, MICRO_CENTER[1] + (z - MICRO_CENTER[1]) * k];
};

const nearPier = (x, z, pad) => {
  const p = city.pier;
  const dx = x - p.x;
  const dz = z - p.z;
  const along = dx * Math.sin(p.yaw) + dz * Math.cos(p.yaw);
  const across = dx * Math.cos(p.yaw) - dz * Math.sin(p.yaw);
  return along > -pad && along < p.length + pad && Math.abs(across) < p.width / 2 + pad;
};

export const CORAL_COLORS = ["#ff2bd6", "#ff7ae6", "#00f0ff", "#ffb347", "#b88cff", "#39ff88"];
export const FISH_COLORS = ["#ffe14d", "#ff7ae6", "#7df9ff", "#ff9a3d", "#c6ff4d", "#b88cff"];
export const JELLY_COLORS = ["#ff7ae6", "#7df9ff", "#b88cff", "#9fffd0"];

const generateSea = (seed) => {
  const rand = mulberry32(seed);
  const range = (a, b) => a + rand() * (b - a);
  const pick = (arr) => arr[Math.floor(rand() * arr.length)];

  // Punto libre en el mar entre dMin y dMax de la orilla
  const seaSpot = (dMin, dMax, pad = 3) => {
    for (let k = 0; k < 30; k++) {
      const a = rand() * Math.PI * 2;
      const [x, z] = seaPoint(a, range(dMin, dMax));
      if (!nearPier(x, z, pad) && !nearMicro(x, z, pad)) return { x, z, y: floorHeight(x, z) };
    }
    return null;
  };
  // Punto del foso lejos de los puentes
  const moatSpot = () => {
    for (let k = 0; k < 30; k++) {
      const [x, z] = moatPoint(rand() * Math.PI * 2, range(MOAT_INNER + 1, MOAT_OUTER - 1));
      if (distToRoad(x, z) > 8 && distToSkills(x, z) > MOAT_INNER) return { x, z, y: MOAT_FLOOR };
    }
    return null;
  };
  const spots = (count, make) => Array.from({ length: count }, make).filter(Boolean);
  // Punto junto a la orilla de la micro isla, lejos del muelle
  const microSpot = (dMin, dMax) => {
    for (let k = 0; k < 30; k++) {
      const a = rand() * Math.PI * 2;
      const r = microRadius(a) + MICRO_BEACH + range(dMin, dMax);
      const x = MICRO_CENTER[0] + Math.cos(a) * r;
      const z = MICRO_CENTER[1] + Math.sin(a) * r;
      if (!nearPier(x, z, 2)) return { x, z, y: floorHeight(x, z) };
    }
    return null;
  };

  const rocks = [...spots(170, () => seaSpot(6, 44)), ...spots(14, () => microSpot(-2, 2))].map((s) => ({
    ...s,
    size: range(0.4, 1.7),
    yaw: rand() * Math.PI * 2,
    tilt: range(-0.3, 0.3),
  }));

  const corals = [...spots(150, () => seaSpot(8, 36)), ...spots(14, moatSpot), ...spots(20, () => microSpot(0.5, 5))].map(
    (s) => ({
    ...s,
    kind: rand() < 0.6 ? "branch" : "dome",
    size: range(0.6, 1.4),
    yaw: rand() * Math.PI * 2,
    color: pick(CORAL_COLORS),
  })
  );

  // Algas: tan altas como deje el agua por encima
  const kelp = [...spots(150, () => seaSpot(14, 44)), ...spots(18, moatSpot)].map((s) => ({
    ...s,
    height: Math.min(range(1.6, 3.4), WATER_LEVEL - 0.25 - s.y),
    yaw: rand() * Math.PI * 2,
  }));

  // Bancos de peces que rodean la isla (y uno en el foso)
  const schools = [
    ...Array.from({ length: 12 }, (_, i) => ({
      path: "sea",
      a0: (i / 12) * Math.PI * 2 + range(-0.2, 0.2),
      d: range(16, 36),
      y: range(-1.9, -1.3),
      speed: range(2.2, 3.6) * (i % 2 ? 1 : -1),
    })),
    { path: "moat", a0: 0, d: (MOAT_INNER + MOAT_OUTER) / 2, y: -1.7, speed: 2.4 },
  ].map((s) => ({
    ...s,
    color: pick(FISH_COLORS),
    fish: Array.from({ length: 11 }, () => ({
      ox: range(-1.3, 1.3),
      oy: range(-0.4, 0.4),
      oz: range(-1.8, 1.8),
      phase: rand() * Math.PI * 2,
      scale: range(0.7, 1.15),
    })),
  }));

  const jellies = spots(30, () => seaSpot(16, 42, 4)).map((s) => ({
    ...s,
    y: range(-2.6, -1.3),
    phase: rand() * Math.PI * 2,
    drift: range(1, 2.5),
    size: range(0.7, 1.2),
    color: pick(JELLY_COLORS),
  }));

  const mantas = Array.from({ length: 6 }, (_, i) => ({
    a0: (i / 6) * Math.PI * 2 + 0.4,
    d: range(30, 42),
    y: range(-3, -2.6),
    speed: range(2.4, 3.2) * (i % 2 ? -1 : 1),
    size: range(0.9, 1.3),
    phase: rand() * Math.PI * 2,
  }));

  const dolphins = Array.from({ length: 5 }, (_, i) => ({
    a0: (i / 5) * Math.PI * 2 + 1.1,
    d: range(26, 38),
    speed: range(5, 6.5),
    period: range(5.5, 8.5),
    offset: rand() * 6,
  }));

  return { rocks, corals, kelp, schools, jellies, mantas, dolphins };
};

// Matas de algas cerca de la orilla (y alrededor de la micro isla), con su
// propia semilla para no mover el resto del contenido del mar. Solo donde hay
// al menos 0.5 de agua; la punta queda siempre bajo la superficie.
const generateSeaweed = (seed) => {
  const rand = mulberry32(seed);
  const range = (a, b) => a + rand() * (b - a);
  const clump = (x, z) => {
    if (nearPier(x, z, 1.5)) return null;
    const y = floorHeight(x, z);
    const room = WATER_LEVEL - y - 0.1;
    if (room < 0.5) return null;
    return {
      x,
      z,
      y,
      height: Math.max(0.5, Math.min(range(1.2, 2.8), room)),
      width: range(0.8, 1.25),
      flip: rand() < 0.5,
    };
  };
  const list = [];
  for (let n = 0; n < 320 && list.length < 240; n++) {
    const a = rand() * Math.PI * 2;
    const [x, z] = seaPoint(a, range(10, 28));
    if (nearMicro(x, z, 2)) continue;
    const c = clump(x, z);
    if (c) list.push(c);
  }
  for (let n = 0; n < 60 && list.length < 270; n++) {
    const a = rand() * Math.PI * 2;
    const r = microRadius(a) + MICRO_BEACH + range(0.5, 6);
    const c = clump(MICRO_CENTER[0] + Math.cos(a) * r, MICRO_CENTER[1] + Math.sin(a) * r);
    if (c) list.push(c);
  }
  return list;
};

export const sea = { ...generateSea(2027), seaweed: generateSeaweed(4242) };
