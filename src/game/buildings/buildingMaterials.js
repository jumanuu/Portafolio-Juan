import {
  getChunkMaterial,
  getCoreMaterial,
  getCrystalMaterial,
  getDarkMaterial,
  getGlassMaterial,
  getMetalMaterial,
  getNeonMaterial,
  getWindowMaterial,
} from "../world/materials";

// Traduce la clave de material de una pieza (archetypes.js) al material compartido
export const resolveMaterial = (key, spec) => {
  switch (key) {
    case "body":
      return getWindowMaterial(spec.windows);
    case "metal":
      return getMetalMaterial(spec.edge);
    case "glass":
      return getGlassMaterial(spec.edge);
    case "crystal":
      return getCrystalMaterial(spec.edge);
    case "neon":
      return getNeonMaterial(spec.edge, 2.4);
    case "neonAlt":
      return getNeonMaterial(spec.windows, 2.6);
    case "tip":
      return getNeonMaterial("#ff2040", 4);
    case "core":
      return getCoreMaterial(spec.edge);
    case "chunk":
      return getChunkMaterial(spec.edge);
    default:
      return getDarkMaterial();
  }
};
