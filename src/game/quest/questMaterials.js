import { AdditiveBlending, DoubleSide, MeshBasicMaterial, MeshStandardMaterial } from "three";
import { neon } from "../world/materials";
import { getGlyphTexture, getStoneTexture } from "./questTextures";

// Materiales compartidos de la misión (piezas, pedestales, arco y haces)
const cache = new Map();
const cached = (key, create) => {
  if (!cache.has(key)) cache.set(key, create());
  return cache.get(key);
};

export const getStoneMaterial = () =>
  cached("stone", () => new MeshStandardMaterial({ map: getStoneTexture(), color: "#b8b4c8", roughness: 0.95, flatShading: true }));
export const getGlassMaterial = (color, intensity = 1.2, opacity = 0.85) =>
  cached(`glass-${color}-${intensity}`, () =>
    new MeshStandardMaterial({
      color,
      emissive: neon(color, intensity),
      roughness: 0.15,
      metalness: 0.1,
      transparent: true,
      opacity,
      flatShading: true,
    })
  );
export const getGlowMaterial = (color, intensity = 2) =>
  cached(`glow-${color}-${intensity}`, () => new MeshBasicMaterial({ color: neon(color, intensity), toneMapped: false }));
export const getGlyphMaterial = (glyph, color, intensity = 2.2) =>
  cached(`glyph-${glyph}-${color}-${intensity}`, () =>
    new MeshBasicMaterial({
      map: getGlyphTexture(glyph),
      color: neon(color, intensity),
      transparent: true,
      blending: AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
      side: DoubleSide,
      forceSinglePass: true,
    })
  );

export const getBeamMaterial = (color) =>
  cached(`beam-${color}`, () =>
    new MeshBasicMaterial({
      color: neon(color, 1.2),
      transparent: true,
      opacity: 0.22,
      blending: AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
      side: DoubleSide,
      forceSinglePass: true,
    })
  );
