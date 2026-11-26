import {
  CanvasTexture,
  Color,
  DoubleSide,
  LineBasicMaterial,
  MeshBasicMaterial,
  MeshStandardMaterial,
  RepeatWrapping,
  SRGBColorSpace,
} from "three";

// Colores con valores > 1 para que el bloom los haga brillar (toneMapped: false)
export const neon = (hex, intensity = 2) => new Color(hex).multiplyScalar(intensity);

const cache = new Map();
const cached = (key, create) => {
  if (!cache.has(key)) cache.set(key, create());
  return cache.get(key);
};

// Ventanas: textura de 4x4 ventanas, algunas encendidas y otras apagadas
const createWindowTexture = () => {
  const size = 64;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const g = canvas.getContext("2d");
  g.fillStyle = "#000";
  g.fillRect(0, 0, size, size);
  let seed = 7;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  for (let row = 0; row < 4; row++) {
    for (let col = 0; col < 4; col++) {
      const lit = rand();
      if (lit < 0.3) continue;
      const level = Math.floor(120 + lit * 135);
      g.fillStyle = `rgb(${level},${level},${level})`;
      g.fillRect(col * 16 + 4, row * 16 + 3, 8, 10);
    }
  }
  const texture = new CanvasTexture(canvas);
  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;
  texture.colorSpace = SRGBColorSpace;
  return texture;
};

const windowTexture = () => cached("windows", createWindowTexture);

// --- Materiales de los edificios con formas (src/game/buildings) ---

// Ventanas compartidas: cada pieza escala sus UV a su tamaño real, así que la
// textura se usa con repeat 1 en cajas, cilindros y gajos por igual.
export const getWindowMaterial = (tint) =>
  cached(`windows-${tint}`, () => {
    return new MeshStandardMaterial({
      color: "#0d0918",
      roughness: 0.55,
      metalness: 0.45,
      emissive: new Color(tint),
      emissiveMap: windowTexture(),
      emissiveIntensity: 1.4,
    });
  });

export const getDarkMaterial = () =>
  cached("dark-metal", () => new MeshStandardMaterial({ color: "#1a1130", roughness: 0.35, metalness: 0.75 }));

// Metal más claro para piezas grandes sin ventanas (platillo): se distingue del fondo
export const getMetalMaterial = (tint) =>
  cached(
    `metal-${tint}`,
    () =>
      new MeshStandardMaterial({
        color: "#4a3d70",
        roughness: 0.28,
        metalness: 0.65,
        emissive: new Color(tint),
        emissiveIntensity: 0.12,
      })
  );

export const getGlassMaterial = (tint) =>
  cached(
    `glass-${tint}`,
    () =>
      new MeshStandardMaterial({
        color: "#0a2a3a",
        emissive: new Color(tint),
        emissiveIntensity: 0.35,
        metalness: 0.3,
        roughness: 0.05,
        transparent: true,
        opacity: 0.55,
        side: DoubleSide,
        // Sin esto, three.js dibuja los transparentes de doble cara en dos pasadas y
        // recompila el programa en cada draw (cientos de veces por frame con escombros)
        forceSinglePass: true,
        depthWrite: false,
      })
  );

export const getCrystalMaterial = (tint) =>
  cached(
    `crystal-${tint}`,
    () =>
      new MeshStandardMaterial({
        color: new Color(tint).multiplyScalar(0.25),
        emissive: new Color(tint),
        emissiveIntensity: 0.85,
        metalness: 0.1,
        roughness: 0.15,
        flatShading: true,
        transparent: true,
        opacity: 0.88,
        side: DoubleSide,
        forceSinglePass: true,
      })
  );

export const getCoreMaterial = (tint) =>
  cached(`core-${tint}`, () => new MeshBasicMaterial({ color: neon(tint, 3.2), toneMapped: false }));

export const getEdgeMaterial = (hex, intensity = 1.8) =>
  cached(`edge-${hex}-${intensity}`, () => new LineBasicMaterial({ color: neon(hex, intensity), toneMapped: false }));

export const getNeonMaterial = (hex, intensity = 2.5) =>
  cached(`neon-${hex}-${intensity}`, () => new MeshBasicMaterial({ color: neon(hex, intensity), toneMapped: false }));

// Cara de cubo de escombro: borde neón y cuatro ventanas. Cada cara de la
// BoxGeometry tiene UV 0..1, así que el borde se dibuja en todas las aristas.
const createChunkTexture = () => {
  const size = 64;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const g = canvas.getContext("2d");
  g.fillStyle = "#000";
  g.fillRect(0, 0, size, size);
  g.fillStyle = "#fff";
  g.fillRect(0, 0, size, 4);
  g.fillRect(0, size - 4, size, 4);
  g.fillRect(0, 0, 4, size);
  g.fillRect(size - 4, 0, 4, size);
  g.fillStyle = "#4a4a4a";
  [
    [14, 14],
    [36, 14],
    [14, 36],
    [36, 36],
  ].forEach(([x, y]) => g.fillRect(x, y, 14, 14));
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
};

export const getChunkMaterial = (hex) =>
  cached(`chunk-${hex}`, () => {
    const map = cached("chunk-texture", createChunkTexture);
    return new MeshStandardMaterial({
      color: "#0d0918",
      roughness: 0.6,
      metalness: 0.4,
      emissive: neon(hex, 1.6),
      emissiveMap: map,
    });
  });

// Gradiente radial para brillos suaves en el suelo
export const getGlowTexture = () =>
  cached("glow", () => {
    const size = 128;
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const g = canvas.getContext("2d");
    const gradient = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    gradient.addColorStop(0, "rgba(255,255,255,1)");
    gradient.addColorStop(0.4, "rgba(255,255,255,0.45)");
    gradient.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = gradient;
    g.fillRect(0, 0, size, size);
    return new CanvasTexture(canvas);
  });
