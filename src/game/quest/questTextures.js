import { CanvasTexture, RepeatWrapping, SRGBColorSpace } from "three";
import { GLYPH_PATHS } from "./glyphs";

// Texturas de la micro isla y del portal dibujadas en canvas: piedra con musgo,
// banda de runas, glifos de las piezas, estandarte y agua de la cascada.

const cache = new Map();
const cached = (key, create) => {
  if (!cache.has(key)) cache.set(key, create());
  return cache.get(key);
};

const mulberry32 = (seed) => () => {
  let t = (seed += 0x6d2b79f5);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

const makeCanvas = (w, h = w) => {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  return [canvas, canvas.getContext("2d")];
};

const toTexture = (canvas, { repeat = false, color = true } = {}) => {
  const texture = new CanvasTexture(canvas);
  if (color) texture.colorSpace = SRGBColorSpace;
  if (repeat) {
    texture.wrapS = RepeatWrapping;
    texture.wrapT = RepeatWrapping;
  }
  texture.anisotropy = 4;
  return texture;
};

// Piedra gris azulada en bloques, con grietas y manchas de musgo
export const getStoneTexture = () =>
  cached("stone", () => {
    const size = 256;
    const [canvas, g] = makeCanvas(size);
    const rand = mulberry32(91);
    g.fillStyle = "#6d6f7c";
    g.fillRect(0, 0, size, size);
    // Manchas de tono
    for (let i = 0; i < 260; i++) {
      const x = rand() * size;
      const y = rand() * size;
      const r = 4 + rand() * 18;
      const l = 80 + rand() * 50;
      g.fillStyle = `rgba(${l},${l + 2},${l + 12},${0.12 + rand() * 0.18})`;
      g.beginPath();
      g.arc(x, y, r, 0, Math.PI * 2);
      g.fill();
    }
    // Juntas de los bloques
    g.strokeStyle = "rgba(25,24,35,0.75)";
    g.lineWidth = 3;
    for (let row = 0; row < 4; row++) {
      const y = row * 64;
      g.beginPath();
      g.moveTo(0, y);
      g.lineTo(size, y);
      g.stroke();
      const shift = row % 2 ? 48 : 0;
      for (let x = shift; x < size + 96; x += 96) {
        g.beginPath();
        g.moveTo(x % size, y);
        g.lineTo(x % size, y + 64);
        g.stroke();
      }
    }
    // Grietas finas
    g.strokeStyle = "rgba(30,28,40,0.5)";
    g.lineWidth = 1;
    for (let i = 0; i < 26; i++) {
      let x = rand() * size;
      let y = rand() * size;
      g.beginPath();
      g.moveTo(x, y);
      for (let k = 0; k < 4; k++) {
        x += (rand() - 0.5) * 22;
        y += (rand() - 0.5) * 22;
        g.lineTo(x, y);
      }
      g.stroke();
    }
    // Musgo
    for (let i = 0; i < 70; i++) {
      const x = rand() * size;
      const y = rand() * size;
      g.fillStyle = `rgba(${60 + rand() * 30},${110 + rand() * 50},${60 + rand() * 20},${0.25 + rand() * 0.3})`;
      g.beginPath();
      g.ellipse(x, y, 3 + rand() * 9, 2 + rand() * 5, rand() * 3, 0, Math.PI * 2);
      g.fill();
    }
    return toTexture(canvas, { repeat: true });
  });

// Banda de runas de nudos (blanca sobre negro: se tiñe con el color del material)
export const getRuneTexture = () =>
  cached("runes", () => {
    const [canvas, g] = makeCanvas(256, 64);
    g.fillStyle = "#000";
    g.fillRect(0, 0, 256, 64);
    g.strokeStyle = "#fff";
    g.shadowColor = "#fff";
    g.shadowBlur = 6;
    g.lineWidth = 3.2;
    g.lineCap = "round";
    // Dos cintas que se cruzan
    [0, Math.PI].forEach((phase) => {
      g.beginPath();
      for (let x = 8; x <= 248; x += 2) {
        const y = 32 + Math.sin((x / 240) * Math.PI * 4 + phase) * 14;
        if (x === 8) g.moveTo(x, y);
        else g.lineTo(x, y);
      }
      g.stroke();
    });
    // Nudos en los cruces y marcas entre ellos
    for (let k = 0; k < 4; k++) {
      const x = 8 + 30 + k * 60;
      g.beginPath();
      g.arc(x, 32, 5, 0, Math.PI * 2);
      g.stroke();
      g.beginPath();
      g.moveTo(x + 30, 8);
      g.lineTo(x + 30, 14);
      g.moveTo(x + 30, 50);
      g.lineTo(x + 30, 56);
      g.stroke();
    }
    g.lineWidth = 2;
    g.strokeRect(3, 3, 250, 58);
    return toTexture(canvas, { color: false });
  });

// Glifo con resplandor sobre fondo transparente (blanco: se tiñe con el material)
export const getGlyphTexture = (glyph) =>
  cached(`glyph-${glyph}`, () => {
    const size = 128;
    const [canvas, g] = makeCanvas(size);
    g.translate(size * 0.1, size * 0.1);
    g.scale((size * 0.8) / 24, (size * 0.8) / 24);
    const path = new Path2D(GLYPH_PATHS[glyph]);
    g.lineCap = "round";
    g.lineJoin = "round";
    g.strokeStyle = "#fff";
    g.shadowColor = "#fff";
    g.shadowBlur = 8;
    g.lineWidth = 1.7;
    g.stroke(path);
    g.shadowBlur = 0;
    g.lineWidth = 1.1;
    g.stroke(path);
    return toTexture(canvas, { color: false });
  });

// Estandarte azul marino con la ola, borde y flecos
export const getBannerTexture = () =>
  cached("banner", () => {
    const [canvas, g] = makeCanvas(128, 256);
    const grad = g.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0, "#1b2650");
    grad.addColorStop(1, "#0d1330");
    g.fillStyle = grad;
    g.fillRect(0, 0, 128, 236);
    // Flecos y punta
    g.fillStyle = "#0d1330";
    g.beginPath();
    g.moveTo(0, 236);
    g.lineTo(64, 256);
    g.lineTo(128, 236);
    g.fill();
    g.strokeStyle = "#c9a45c";
    g.lineWidth = 4;
    g.strokeRect(8, 8, 112, 222);
    // Ola en el centro
    g.save();
    g.translate(22, 70);
    g.scale(84 / 24, 84 / 24);
    g.strokeStyle = "#e8f6ff";
    g.lineWidth = 1.8;
    g.lineCap = "round";
    g.stroke(new Path2D(GLYPH_PATHS.wave));
    g.restore();
    g.fillStyle = "#3ad8ff";
    g.beginPath();
    g.arc(64, 48, 5, 0, Math.PI * 2);
    g.fill();
    return toTexture(canvas);
  });

// Agua que cae: franjas verticales que se repiten (se desplaza en el material)
export const getFallTexture = () =>
  cached("fall", () => {
    const [canvas, g] = makeCanvas(64, 128);
    const rand = mulberry32(17);
    g.fillStyle = "rgba(160,220,255,0.55)";
    g.fillRect(0, 0, 64, 128);
    for (let i = 0; i < 40; i++) {
      const x = rand() * 64;
      const y = rand() * 128;
      const len = 20 + rand() * 50;
      g.fillStyle = `rgba(255,255,255,${0.35 + rand() * 0.5})`;
      g.fillRect(x, y, 1 + rand() * 2.5, len);
      if (y + len > 128) g.fillRect(x, y - 128, 1 + rand() * 2.5, len);
    }
    return toTexture(canvas, { repeat: true });
  });
