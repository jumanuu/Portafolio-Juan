import { city, MAP_HALF } from "../config/cityLayout";
import { LIGHTHOUSE, MICRO_CENTER } from "../config/islandShape";
import { useGameStore } from "../store/useGameStore";
import { createShadeTexture } from "./bakedShade";

// Sombra horneada de la isla principal (y la micro isla): edificios, árboles,
// palmeras, arbustos, farolas y el faro. Se calcula una vez, la primera vez que se pide.

const PALM_HEIGHT = 5.5; // como en props/Vegetation.jsx
const PALM_BEND = 1.2;

const bounds = () => {
  const xs = [-MAP_HALF, MAP_HALF, MICRO_CENTER[0] - 24, MICRO_CENTER[0] + 24];
  const zs = [-MAP_HALF, MAP_HALF, MICRO_CENTER[1] - 24, MICRO_CENTER[1] + 24];
  const x0 = Math.min(...xs);
  const z0 = Math.min(...zs);
  return { x0, z0, size: Math.max(Math.max(...xs) - x0, Math.max(...zs) - z0) };
};

const casters = () => [
  ...city.buildings.map((b) => ({ kind: "rect", x: b.x, z: b.z, w: b.w, d: b.d, h: b.h })),
  ...city.trees.map((t) => ({ kind: "circle", x: t.x, z: t.z, r: t.size * 0.95, h: t.height + t.size * 0.6, base: t.height - t.size * 0.3, foot: 0.45 })),
  ...city.palms.map((p) => {
    const k = p.height / PALM_HEIGHT;
    return {
      kind: "circle",
      x: p.x + Math.sin(p.yaw) * PALM_BEND * k,
      z: p.z + Math.cos(p.yaw) * PALM_BEND * k,
      r: 1.9 * k,
      h: p.height,
      base: p.height - 0.8,
      foot: 0.4,
    };
  }),
  ...city.bushes.map((b) => ({ kind: "circle", x: b.x, z: b.z, r: b.size * 0.8, h: b.size * 0.9, foot: b.size * 0.7 })),
  ...city.props.filter((p) => p.type === "lamp").map((p) => ({ kind: "circle", x: p.x, z: p.z, r: 0.25, h: 4, foot: 0.3 })),
  { kind: "circle", x: LIGHTHOUSE[0], z: LIGHTHOUSE[1], r: 2, h: 12, foot: 2.4 },
];

let shade = null;
export const getIslandShade = () => {
  if (!shade) {
    const rect = bounds();
    const resolution = useGameStore.getState().lowQuality ? 1024 : 2048;
    shade = { texture: createShadeTexture({ rect, casters: casters(), resolution }), rect, strength: 1 };
  }
  return shade;
};
