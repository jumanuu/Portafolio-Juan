import { SECTION_POSITIONS } from "./islandShape";

// Secciones del CV en la isla. La posición sale de islandShape.js (coordenadas
// de pantalla convertidas al mundo); cada sección es una plaza circular junto
// a la carretera. Para mover una sección, edita SECTION_SCREEN allí.
export const ZONE_RADIUS = 5.5;

export const zones = [
  { id: "inicio", color: "#d9c8ff", panel: "about", icon: "inicio" },
  { id: "megaguay", color: "#ff2bd6", panel: "experience", entry: "megaguay", icon: "gear" },
  { id: "skills", color: "#4d8bff", panel: "skills", icon: "skills" },
  { id: "freelance", color: "#b88cff", panel: "freelance", icon: "cart" },
  { id: "education", color: "#ffe14d", panel: "education", icon: "education" },
  { id: "contact", color: "#3d9bff", panel: "contact", icon: "contact" },
  { id: "feedback", color: "#39ff88", panel: "feedback", icon: "feedback" },
].map((z) => ({ ...z, position: SECTION_POSITIONS[z.id] }));

// Texto pequeño sobre el título: "SECCIÓN 0X"
export const getZoneKicker = (zone, index, t) => `${t.game.section} 0${index + 1}`;

// `t` es translations[language]
export const getZoneTitle = (zoneId, t) => {
  return t.game.sections?.[zoneId] ?? "";
};
