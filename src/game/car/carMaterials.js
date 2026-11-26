import { CanvasTexture, Color, MeshStandardMaterial, RepeatWrapping, SRGBColorSpace } from "three";

// Materiales propios del coche. Viven aquí (no en world/materials.js) para que el
// coche se pueda cambiar sin tocar los materiales compartidos con los edificios.

export const CAR_ORANGE = "#ff7a1a";
// Neón: naranja más profundo, porque al multiplicarlo para el bloom el verde se
// satura y un naranja claro acaba viéndose amarillo
export const CAR_NEON = "#ff5200";
export const CAR_NEON_INTENSITY = 2.2;
export const CAR_TAIL = "#ff3a10";
export const CAR_HEADLIGHT = "#fff1dc";
export const CAR_DASH = "#5a6bff";

const cache = new Map();
const cached = (key, create) => {
  if (!cache.has(key)) cache.set(key, create());
  return cache.get(key);
};

// Fibra de carbono en sarga 2x2: celdas con degradado alternando dirección,
// más un poco de grano. Se usa como color y como relieve (bumpMap).
const createCarbonCanvas = () => {
  const size = 256;
  const cell = 8;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const g = canvas.getContext("2d");
  g.fillStyle = "#2b2e35";
  g.fillRect(0, 0, size, size);

  for (let row = 0; row < size / cell; row++) {
    for (let col = 0; col < size / cell; col++) {
      const x = col * cell;
      const y = row * cell;
      const horizontal = (Math.floor((col + row) / 2) % 2) === 0;
      const gradient = horizontal
        ? g.createLinearGradient(x, y, x, y + cell)
        : g.createLinearGradient(x, y, x + cell, y);
      gradient.addColorStop(0, "#26292f");
      gradient.addColorStop(0.5, "#454a55");
      gradient.addColorStop(1, "#26292f");
      g.fillStyle = gradient;
      g.fillRect(x, y, cell - 1, cell - 1);
    }
  }

  let seed = 11;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  for (let i = 0; i < 1800; i++) {
    const level = Math.floor(60 + rand() * 70);
    g.fillStyle = `rgba(${level},${level},${level + 6},0.35)`;
    g.fillRect(rand() * size, rand() * size, 1, 1);
  }
  return canvas;
};

const carbonCanvas = () => cached("carbon-canvas", createCarbonCanvas);

const carbonTexture = (key, colorSpace) =>
  cached(key, () => {
    const texture = new CanvasTexture(carbonCanvas());
    texture.wrapS = RepeatWrapping;
    texture.wrapT = RepeatWrapping;
    texture.repeat.set(5, 4);
    texture.anisotropy = 4;
    if (colorSpace) texture.colorSpace = colorSpace;
    return texture;
  });

// Carrocería: grafito con textura de carbono (referencia 1) y brillo metálico
export const getCarBodyMaterial = () =>
  cached(
    "body",
    () =>
      new MeshStandardMaterial({
        color: "#9aa0ad",
        map: carbonTexture("carbon-map", SRGBColorSpace),
        bumpMap: carbonTexture("carbon-bump"),
        bumpScale: 0.8,
        metalness: 0.55,
        roughness: 0.38,
        emissive: new Color(CAR_ORANGE),
        emissiveIntensity: 0.03,
      })
  );

// Piezas oscuras lisas (bajos, aletas, cubos de los propulsores)
export const getCarTrimMaterial = () =>
  cached("trim", () => new MeshStandardMaterial({ color: "#16181d", metalness: 0.7, roughness: 0.3 }));

// Burbuja de cristal: transparente para que se vea el interior naranja
export const getCarGlassMaterial = () =>
  cached(
    "glass",
    () =>
      new MeshStandardMaterial({
        color: "#0c1418",
        emissive: new Color("#ff9a5a"),
        emissiveIntensity: 0.04,
        metalness: 0.7,
        roughness: 0.06,
        transparent: true,
        opacity: 0.72,
        depthWrite: false,
      })
  );

// Luz bajo el coche: degradado radial que se desvanece suave hacia afuera
// (más gradual que el brillo compartido de world/materials.js)
export const getCarGlowTexture = () =>
  cached("glow", () => {
    const size = 256;
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const g = canvas.getContext("2d");
    const gradient = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    // alphaMap lee el canal verde: se pinta en grises opacos sobre negro
    gradient.addColorStop(0, "rgb(230,230,230)");
    gradient.addColorStop(0.2, "rgb(166,166,166)");
    gradient.addColorStop(0.45, "rgb(72,72,72)");
    gradient.addColorStop(0.7, "rgb(20,20,20)");
    gradient.addColorStop(1, "rgb(0,0,0)");
    g.fillStyle = gradient;
    g.fillRect(0, 0, size, size);
    return new CanvasTexture(canvas);
  });

// Asientos naranjas del interior (referencia 1)
export const getCarSeatMaterial = () =>
  cached(
    "seat",
    () =>
      new MeshStandardMaterial({
        color: "#b8501f",
        emissive: new Color("#ff5a10"),
        emissiveIntensity: 0.12,
        roughness: 0.7,
        metalness: 0.05,
      })
  );
