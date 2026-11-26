// Zonas del CV dentro de la ciudad. `position` es [x, z] en el mundo y
// coincide con el centro de una manzana (±14, ±42, ±70, ±98; ver cityLayout.js), que queda libre
// de edificios para funcionar como plaza.
export const ZONE_RADIUS = 5.5;

export const HUB = {
  id: "hub",
  position: [0, 0],
  color: "#ffffff",
};

export const zones = [
  { id: "about", position: [-14, -14], color: "#00f0ff", panel: "about", icon: "about" },
  { id: "experience", position: [42, -42], color: "#ff2bd6", panel: "experience", icon: "experience" },
  { id: "frontend", position: [14, 14], color: "#b88cff", panel: "projects", category: "frontend", icon: "frontend" },
  { id: "video", position: [42, 14], color: "#ff8a3d", panel: "projects", category: "video", icon: "video" },
  { id: "graphics", position: [14, 42], color: "#39ff88", panel: "projects", category: "graphics", icon: "graphics" },
  { id: "uxui", position: [42, 42], color: "#ffe14d", panel: "projects", category: "UX/UI", icon: "uxui" },
  { id: "contact", position: [-42, 42], color: "#4d8bff", panel: "contact", icon: "contact" },
];

// Flechas en el centro hacia cada distrito. Proyectos no lleva señal (su
// primera plaza está justo delante) y "Sobre mí" va sin texto: en la vista
// isométrica las etiquetas se superpondrían con los hologramas de esas zonas.
export const signposts = [
  { id: "about", target: [-14, -14], color: "#00f0ff", label: false },
  { id: "experience", target: [42, -42], color: "#ff2bd6", label: true },
  { id: "contact", target: [-42, 42], color: "#4d8bff", label: true },
];

// Texto pequeño sobre el título: "PROYECTOS" en las plazas de proyectos, "DISTRITO 0X" en el resto
export const getZoneKicker = (zone, index, t) =>
  zone.panel === "projects" ? t.projects.title : `${t.game.district} 0${index + 1}`;

// `t` es translations[language]
export const getZoneTitle = (zoneId, t) => {
  if (zoneId === "hub") return t.game.hub;
  if (zoneId === "projects") return t.projects.title;
  const zone = zones.find((z) => z.id === zoneId);
  if (!zone) return "";
  switch (zone.panel) {
    case "about":
      return t.about.title;
    case "experience":
      return t.experience.title;
    case "projects":
      return t.projects.categories[zone.category];
    default:
      return t.game.zones.contact;
  }
};
