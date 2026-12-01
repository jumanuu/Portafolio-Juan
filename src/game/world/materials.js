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

// --- Fachada: 4x4 ventanas por tesela (archetypes.js: TILE_X x TILE_Y) ---------
// `map`: pared clara con juntas por piso y ventanas con marco, cristal oscuro con
// reflejo, parteluz y alféizar (el color lo pone el material). `emissiveMap`: solo
// las ventanas encendidas. Los bordes de cada celda son pared lisa: techos y caras
// interiores usan el punto DARK_UV (0.02, 0.02) de la textura.
const FACADE = 256;
const CELL = FACADE / 4;
const WIN = { x: 14, y: 10, w: 36, h: 44 }; // ventana dentro de su celda (px)

const textureFrom = (canvas) => {
  const texture = new CanvasTexture(canvas);
  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
};

const createFacadeTextures = () => {
  const make = () => {
    const canvas = document.createElement("canvas");
    canvas.width = FACADE;
    canvas.height = FACADE;
    return [canvas, canvas.getContext("2d")];
  };
  const [wallCanvas, w] = make();
  const [glowCanvas, e] = make();
  let seed = 7;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };

  // Pared: tono claro con paneles muy suaves y una junta fina por piso
  w.fillStyle = "rgb(232, 232, 238)";
  w.fillRect(0, 0, FACADE, FACADE);
  e.fillStyle = "#000";
  e.fillRect(0, 0, FACADE, FACADE);
  for (let row = 0; row < 4; row++) {
    for (let col = 0; col < 4; col++) {
      const x0 = col * CELL;
      const y0 = row * CELL;
      w.fillStyle = `rgba(255, 255, 255, ${0.08 + rand() * 0.1})`;
      w.fillRect(x0 + 2, y0 + 2, CELL - 4, CELL - 4);
      w.fillStyle = "rgba(150, 146, 170, 0.55)";
      w.fillRect(x0, y0 + CELL - 2, CELL, 2); // junta del piso
      w.fillStyle = "rgba(150, 146, 170, 0.2)";
      w.fillRect(x0 + CELL - 1, y0, 1, CELL); // junta entre paneles

      const x = x0 + WIN.x;
      const y = y0 + WIN.y;
      // Marco claro y sombra del hueco
      w.fillStyle = "rgb(150, 146, 168)";
      w.fillRect(x - 1, y - 1, WIN.w + 2, WIN.h + 2);
      w.fillStyle = "rgb(250, 250, 252)";
      w.fillRect(x, y, WIN.w, WIN.h);
      // Cristal oscuro con degradado y reflejo diagonal
      const gx = x + 3;
      const gy = y + 3;
      const gw = WIN.w - 6;
      const gh = WIN.h - 6;
      const glass = w.createLinearGradient(0, gy, 0, gy + gh);
      glass.addColorStop(0, "rgb(84, 92, 120)");
      glass.addColorStop(1, "rgb(42, 46, 66)");
      w.fillStyle = glass;
      w.fillRect(gx, gy, gw, gh);
      w.save();
      w.beginPath();
      w.rect(gx, gy, gw, gh);
      w.clip();
      w.fillStyle = "rgba(200, 215, 255, 0.22)";
      w.beginPath();
      w.moveTo(gx + gw * 0.15, gy + gh);
      w.lineTo(gx + gw * 0.45, gy + gh);
      w.lineTo(gx + gw * 1.05, gy);
      w.lineTo(gx + gw * 0.75, gy);
      w.fill();
      w.restore();

      // Ventana encendida (las mismas ~70 % de antes): interior cálido con
      // degradado y, a veces, persiana o cortina
      const lit = rand();
      if (lit >= 0.3) {
        const level = 150 + lit * 105;
        const inside = e.createLinearGradient(0, gy, 0, gy + gh);
        inside.addColorStop(0, `rgb(${level}, ${level}, ${level})`);
        inside.addColorStop(1, `rgb(${level * 0.6}, ${level * 0.6}, ${level * 0.6})`);
        e.fillStyle = inside;
        e.fillRect(gx, gy, gw, gh);
        const extra = rand();
        e.fillStyle = "rgba(0, 0, 0, 0.55)";
        if (extra < 0.3) {
          for (let s = 0; s < gh * 0.45; s += 4) e.fillRect(gx, gy + s, gw, 2); // persiana a medio bajar
        } else if (extra < 0.5) {
          e.fillRect(gx, gy, gw * 0.3, gh); // cortina a un lado
        }
      }
      // Parteluz, travesaño y alféizar (tapan también la luz)
      w.fillStyle = "rgb(250, 250, 252)";
      w.fillRect(x + WIN.w / 2 - 1.5, y, 3, WIN.h);
      w.fillRect(x, y + WIN.h * 0.33, WIN.w, 3);
      e.fillStyle = "#000";
      e.fillRect(x + WIN.w / 2 - 1.5, y, 3, WIN.h);
      e.fillRect(x, y + WIN.h * 0.33, WIN.w, 3);
      w.fillStyle = "rgb(255, 255, 255)";
      w.fillRect(x - 3, y + WIN.h, WIN.w + 6, 3);
      w.fillStyle = "rgba(120, 116, 140, 0.5)";
      w.fillRect(x - 3, y + WIN.h + 3, WIN.w + 6, 2);
    }
  }
  return { map: textureFrom(wallCanvas), emissiveMap: textureFrom(glowCanvas) };
};

const facadeTextures = () => cached("facade", createFacadeTextures);

// Pared de los edificios: lavanda grisácea como los adoquines del suelo, con un
// toque del color de cada edificio
const WALL = "#9a92b6";
const wallColor = (tint) => new Color(WALL).lerp(new Color(tint), 0.12);

// --- Materiales de los edificios con formas (src/game/buildings) ---

// Ventanas compartidas: cada pieza escala sus UV a su tamaño real, así que la
// textura se usa con repeat 1 en cajas, cilindros y gajos por igual.
export const getWindowMaterial = (tint) =>
  cached(`windows-${tint}`, () => {
    const { map, emissiveMap } = facadeTextures();
    return new MeshStandardMaterial({
      color: wallColor(tint),
      map,
      roughness: 0.75,
      metalness: 0.1,
      emissive: new Color(tint),
      emissiveMap,
      emissiveIntensity: 1.2,
    });
  });

export const getDarkMaterial = () =>
  cached("dark-metal", () => new MeshStandardMaterial({ color: "#6a6288", roughness: 0.5, metalness: 0.3 }));

// Metal más claro para piezas grandes sin ventanas (platillo): se distingue del fondo
export const getMetalMaterial = (tint) =>
  cached(
    `metal-${tint}`,
    () =>
      new MeshStandardMaterial({
        color: "#7a70a0",
        roughness: 0.35,
        metalness: 0.5,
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
      color: wallColor(hex),
      roughness: 0.75,
      metalness: 0.1,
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
