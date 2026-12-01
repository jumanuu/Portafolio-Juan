import { DINO_BEACH, DINO_CENTER, DINO_MAX_RADIUS, dinoContent, NEST, VOLCANO } from "../config/dinoIsland";
import { useGameStore } from "../store/useGameStore";
import { createShadeTexture } from "../world/bakedShade";

// Sombra horneada de la isla de los dinosaurios: coníferas, cícadas, rocas,
// el nido y el volcán. Se calcula una vez, la primera vez que se pide.

const { conifers, cycads, boulders, nestRocks } = dinoContent;

const casters = () => [
  ...conifers.map((t) => ({ kind: "circle", x: t.x, z: t.z, r: t.size * 0.95, h: t.height * 0.95, base: t.height * 0.32, foot: 0.5 })),
  ...cycads.map((c) => ({ kind: "circle", x: c.x, z: c.z, r: 1.7, h: c.height + 0.4, base: c.height - 0.2, foot: 0.45 })),
  ...boulders.map((b) => ({ kind: "circle", x: b.x, z: b.z, r: b.size * 1.1, h: b.size * 0.8, foot: b.size * 1.2 })),
  ...nestRocks.map((r) => ({ kind: "circle", x: r.x, z: r.z, r: r.size, h: r.size * 0.5, foot: r.size })),
  { kind: "circle", x: NEST.center[0], z: NEST.center[1], r: 2.6, h: 0.6, foot: 2.8 },
  { kind: "circle", x: VOLCANO.center[0], z: VOLCANO.center[1], r: VOLCANO.radius * 0.75, h: VOLCANO.height * 0.55, foot: VOLCANO.radius + 1 },
];

let shade = null;
export const getDinoShade = () => {
  if (!shade) {
    const half = DINO_MAX_RADIUS + DINO_BEACH + 6;
    const rect = { x0: DINO_CENTER[0] - half, z0: DINO_CENTER[1] - half, size: half * 2 };
    const resolution = useGameStore.getState().lowQuality ? 1024 : 2048;
    shade = { texture: createShadeTexture({ rect, casters: casters(), resolution }), rect, strength: 1 };
  }
  return shade;
};
