import {
  floorHeight,
  fromPolar,
  landRadius,
  MICRO_BEACH,
  MICRO_CENTER,
  microRadius,
  PIER_DIR,
  PLATEAU_CENTER,
  PLATEAU_H,
  SKILLS_CENTER,
  SUB_DEPTH,
  toWorld,
  WATER_LEVEL,
} from "./islandShape";

// Misión del portal: 5 piezas repartidas por el mapa, la micro isla con el arco
// (al final del muelle), los anillos de la carga de marea y la planicie blanca.

// Altura del centro de una pieza: bajo el agua flota a la altura del submarino
const pieceSpot = (id, [x, z], extra = {}) => {
  const base = floorHeight(x, z);
  const underwater = base < WATER_LEVEL;
  const y = underwater ? Math.max(base, SUB_DEPTH) + 0.85 : base + 1.7;
  return { id, x, z, base, y, underwater, ...extra };
};

// Orden = orden de los encajes del arco y de los huecos del HUD
export const PIECES = [
  // Bajo el agua frente a la playa de Inicio: hay que usar el submarino
  pieceSpot("tide", fromPolar(1.9, landRadius(1.9) + 20), { color: "#2ee6ff", glyph: "wave" }),
  // En el fondo del foso de Skills
  pieceSpot("abyss", [SKILLS_CENTER[0] + Math.cos(2) * 18, SKILLS_CENTER[1] + Math.sin(2) * 18], {
    color: "#b46bff",
    glyph: "waves",
  }),
  // En la punta de la península del faro
  pieceSpot("volcano", fromPolar(-0.105, 124), { color: "#ff7a1a", glyph: "flame" }),
  // En el parque de la izquierda (cerca de MegaGuay)
  pieceSpot("wind", toWorld([-86, -14]), { color: "#2dffb0", glyph: "spiral" }),
  // En la arena del extremo opuesto de la isla
  pieceSpot("star", fromPolar(-2.42, landRadius(-2.42) + 3), { color: "#ffd166", glyph: "star" }),
];
export const PIECE_IDS = PIECES.map((p) => p.id);
export const PIECE_BY_ID = Object.fromEntries(PIECES.map((p) => [p.id, p]));
export const PIECE_CLEAR = 4; // radio sin edificios, árboles ni objetos alrededor de cada pieza

// --- Portal (sobre la meseta de la micro isla, de cara al muelle)
export const PORTAL_YAW = Math.atan2(-PIER_DIR[0], -PIER_DIR[1]); // +z local mira hacia el muelle
export const ARCH_INNER = 3.1;
export const ARCH_OUTER = 4.4;
export const ARCH_DEPTH = 1.1;
export const PORTAL_POS = [PLATEAU_CENTER[0], PLATEAU_H, PLATEAU_CENTER[1]];
// Centro del anillo: la parte de abajo queda enterrada en la meseta
export const ARCH_CENTER_Y = ARCH_INNER - 0.35;
// Plaza de activación: delante del arco, hacia la escalera
export const ACTIVATION_OFFSET = 3; // distancia al arco (local +z)
export const ACTIVATION_RADIUS = 2.4;
export const IGNITE_SPEED = 22; // hace falta turbo (la velocidad normal máxima es 20)
export const CHARGE_TIME = 45; // segundos para cruzar los anillos
export const INSTALL_TIME = 1.6; // segundos que tardan las piezas en volar al arco
export const PORTAL_COOLDOWN = 1.5; // tras encenderse, antes de poder cruzarlo

// --- Anillos de la carga de marea: alrededor de la micro isla, sin tapar el muelle
const TOWARD_MAIN = Math.atan2(-PIER_DIR[1], -PIER_DIR[0]);
export const TIDE_RINGS = [1.05, 2.05, Math.PI, -2.05, -1.05].map((rel, i) => {
  const a = TOWARD_MAIN + rel;
  const r = microRadius(a) + MICRO_BEACH + 5.5;
  const x = MICRO_CENTER[0] + Math.cos(a) * r;
  const z = MICRO_CENTER[1] + Math.sin(a) * r;
  // A la altura del coche sumergido; el anillo mira en la dirección de la vuelta
  const y = Math.max(floorHeight(x, z), SUB_DEPTH) + 0.7;
  return { index: i, x, z, y, yaw: Math.atan2(-Math.sin(a), Math.cos(a)) };
});
export const RING_RADIUS = 2;

// --- Planicie blanca: lejos del mapa y del agua
export const PLAIN_CENTER = [1200, 1200];
export const PLAIN_SKY = "#eeedf4"; // fondo y niebla en la planicie: horizonte blanco
export const PLAIN_RADIUS = 120;
export const PLAIN_LIMIT = 100; // el coche no puede alejarse más del centro
export const PLAIN_PORTAL = [PLAIN_CENTER[0], PLAIN_CENTER[1] - 10];
export const PLAIN_PORTAL_YAW = 0; // mira hacia +z
export const PLAIN_SPAWN = { x: PLAIN_PORTAL[0], z: PLAIN_PORTAL[1] + 8, yaw: 0 };
export const distToPlain = (x, z) => Math.hypot(x - PLAIN_CENTER[0], z - PLAIN_CENTER[1]);
export const inPlain = (x, z) => distToPlain(x, z) < PLAIN_RADIUS + 40;

// Al volver: sobre la meseta, delante del arco y mirando hacia la escalera
export const ISLAND_RETURN = {
  x: PLATEAU_CENTER[0] - PIER_DIR[0] * (ACTIVATION_OFFSET + 1.2),
  z: PLATEAU_CENTER[1] - PIER_DIR[1] * (ACTIVATION_OFFSET + 1.2),
  yaw: PORTAL_YAW,
};
