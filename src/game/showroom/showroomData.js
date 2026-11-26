// Datos de la sala de muestras de edificios (?showroom)

export const ARCHETYPES = [
  {
    type: "block",
    name: "Bloque (actual)",
    description: "La caja de siempre. Se rompe en cubos pequeños.",
    edge: "#b88cff",
    windows: "#cdb4ff",
  },
  {
    type: "stepped",
    name: "Rascacielos escalonado",
    description: "Cuerpos que se estrechan, con franjas neón y antena.",
    edge: "#00f0ff",
    windows: "#7df9ff",
  },
  {
    type: "ringed",
    name: "Torre de anillos",
    description: "Cilindro con anillos neón flotando a su alrededor.",
    edge: "#ff2bd6",
    windows: "#ff7ae6",
  },
  {
    type: "dome",
    name: "Cúpula alienígena",
    description: "Cúpula de paneles de vidrio con un núcleo que brilla.",
    edge: "#39ff88",
    windows: "#7dffcf",
  },
  {
    type: "crystals",
    name: "Agujas de cristal",
    description: "Racimo de prismas hexagonales de alturas distintas.",
    edge: "#7df9ff",
    windows: "#7df9ff",
  },
  {
    type: "twisted",
    name: "Torre retorcida",
    description: "Placas apiladas, cada una girada sobre la anterior.",
    edge: "#ffe14d",
    windows: "#fff3a8",
  },
  {
    type: "saucer",
    name: "Platillo",
    description: "Un platillo volador sobre un tallo segmentado.",
    edge: "#ff8a3d",
    windows: "#ffc89a",
  },
];

export const SIZES = [
  { label: "Baja", w: 5, d: 5, h: 7 },
  { label: "Media", w: 7, d: 7, h: 14 },
  { label: "Alta", w: 9, d: 9, h: 24 },
];

export const BREAK_STYLES = [
  { key: "shatter", name: "Fragmentos" },
  { key: "topple", name: "Vuelco" },
  { key: "collapse", name: "Derrumbe / cascada" },
  { key: "dissolve", name: "Desintegración holográfica" },
];

export const COL_SPACING = 30; // entre alturas (eje X, el coche entra por -X)
export const ROW_SPACING = 20; // entre formas (eje Z)
export const RAM_SPEED = 24;
