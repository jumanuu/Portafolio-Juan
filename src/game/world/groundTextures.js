import { CanvasTexture, DoubleSide, Float32BufferAttribute, MeshStandardMaterial, RepeatWrapping, SRGBColorSpace } from "three";

// Texturas del suelo y de los árboles dibujadas en canvas (sin imágenes
// externas). Todas se repiten sin costuras: el ruido se envuelve en los bordes
// y lo que se dibuja cerca de un borde se repite al otro lado.

const mulberry32 = (seed) => () => {
  let t = (seed += 0x6d2b79f5);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

// Ruido de valor periódico: una rejilla de `cells` x `cells` interpolada
const valueNoise = (size, cells, rand) => {
  const grid = Array.from({ length: cells * cells }, () => rand());
  const at = (i, j) => grid[((j + cells) % cells) * cells + ((i + cells) % cells)];
  const smooth = (t) => t * t * (3 - 2 * t);
  return (x, y) => {
    const fx = (x / size) * cells;
    const fy = (y / size) * cells;
    const i = Math.floor(fx);
    const j = Math.floor(fy);
    const tx = smooth(fx - i);
    const ty = smooth(fy - j);
    const a = at(i, j) + (at(i + 1, j) - at(i, j)) * tx;
    const b = at(i, j + 1) + (at(i + 1, j + 1) - at(i, j + 1)) * tx;
    return a + (b - a) * ty;
  };
};

const makeCanvas = (size) => {
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  return [canvas, canvas.getContext("2d")];
};

// Recorre los píxeles: `fn(x, y)` devuelve [r, g, b] o [r, g, b, a]
const paintPixels = (g, size, fn) => {
  const img = g.getImageData(0, 0, size, size);
  const d = img.data;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const k = (y * size + x) * 4;
      const c = fn(x, y, d[k], d[k + 1], d[k + 2], d[k + 3]);
      d[k] = c[0];
      d[k + 1] = c[1];
      d[k + 2] = c[2];
      d[k + 3] = c[3] ?? 255;
    }
  }
  g.putImageData(img, 0, 0);
};

// Dibuja `fn(ox, oy)` en las copias necesarias para que cruce los bordes
const wrapped = (size, x, y, reach, fn) => {
  const xs = [0];
  const ys = [0];
  if (x < reach) xs.push(size);
  if (x > size - reach) xs.push(-size);
  if (y < reach) ys.push(size);
  if (y > size - reach) ys.push(-size);
  xs.forEach((ox) => ys.forEach((oy) => fn(ox, oy)));
};

const clamp255 = (v) => (v < 0 ? 0 : v > 255 ? 255 : v);

// --- Asfalto: casi negro con granos claros (como grava en el alquitrán)
const drawAsphalt = (size) => {
  const [canvas, g] = makeCanvas(size);
  const rand = mulberry32(11);
  const big = valueNoise(size, 6, rand);
  const mid = valueNoise(size, 24, rand);
  paintPixels(g, size, (x, y) => {
    let v = 50 + big(x, y) * 18 + mid(x, y) * 10 + rand() * 14;
    const r = rand();
    if (r < 0.07) v = 160 + rand() * 95; // grano claro
    else if (r < 0.12) v = 70 + rand() * 40;
    else if (r < 0.2) v *= 0.55; // poro oscuro
    return [v, v, v * 1.03];
  });
  return canvas;
};

// --- Arena: beige con granos y suaves ondas de sombra
const drawSand = (size) => {
  const [canvas, g] = makeCanvas(size);
  const rand = mulberry32(23);
  const shade = valueNoise(size, 5, rand);
  const warp = valueNoise(size, 4, rand);
  const grain = valueNoise(size, 64, rand);
  paintPixels(g, size, (x, y) => {
    // 3 ondas por tesela, deformadas por el ruido: se repite sin costura
    const wave = Math.sin(Math.PI * 2 * ((y + x * 0.35) / size) * 3 + warp(x, y) * 5);
    let k = 1 + (shade(x, y) - 0.5) * 0.22 + wave * 0.07 + (grain(x, y) - 0.5) * 0.12 + (rand() - 0.5) * 0.16;
    const r = rand();
    if (r < 0.025) k *= 1.25; // grano brillante
    else if (r < 0.05) k *= 0.7; // grano oscuro
    return [clamp255(206 * k), clamp255(170 * k), clamp255(118 * k)];
  });
  return canvas;
};

// --- Adoquines: losas rectangulares de varios tamaños y tonos de gris
const drawPavers = (size) => {
  const [canvas, g] = makeCanvas(size);
  const rand = mulberry32(37);
  const cells = 16;
  const cell = size / cells;
  const taken = new Uint8Array(cells * cells);
  const free = (i, j, w, h) => {
    if (i + w > cells || j + h > cells) return false;
    for (let a = 0; a < w; a++) for (let b = 0; b < h; b++) if (taken[(j + b) * cells + i + a]) return false;
    return true;
  };
  const shapes = [
    [2, 2],
    [2, 1],
    [1, 2],
    [1, 1],
    [3, 2],
    [2, 3],
  ];
  g.fillStyle = "#3a3a3c";
  g.fillRect(0, 0, size, size);
  for (let j = 0; j < cells; j++) {
    for (let i = 0; i < cells; i++) {
      if (taken[j * cells + i]) continue;
      const options = shapes.filter(([w, h]) => free(i, j, w, h));
      const [w, h] = rand() < 0.75 ? options[Math.floor(rand() * Math.min(options.length, 4))] : options[0];
      for (let a = 0; a < w; a++) for (let b = 0; b < h; b++) taken[(j + b) * cells + i + a] = 1;
      const v = 120 + rand() * 50;
      const x = i * cell + 1.5;
      const y = j * cell + 1.5;
      const pw = w * cell - 3;
      const ph = h * cell - 3;
      g.fillStyle = `rgb(${v}, ${v}, ${v + 2})`;
      g.fillRect(x, y, pw, ph);
      // Bisel: luz arriba a la izquierda, sombra abajo a la derecha
      g.fillStyle = "rgba(255, 255, 255, 0.12)";
      g.fillRect(x, y, pw, 1.5);
      g.fillRect(x, y, 1.5, ph);
      g.fillStyle = "rgba(0, 0, 0, 0.18)";
      g.fillRect(x, y + ph - 1.5, pw, 1.5);
      g.fillRect(x + pw - 1.5, y, 1.5, ph);
    }
  }
  // Manchas de cemento (moteado)
  const blotch = valueNoise(size, 20, rand);
  const fine = valueNoise(size, 80, rand);
  paintPixels(g, size, (x, y, r, gr, b) => {
    const k = 0.86 + blotch(x, y) * 0.22 + (fine(x, y) - 0.5) * 0.1 + (rand() - 0.5) * 0.06;
    return [clamp255(r * k), clamp255(gr * k), clamp255(b * k)];
  });
  return canvas;
};

// --- Césped: base verde con muchas briznas cortas en varios tonos
const drawGrass = (size) => {
  const [canvas, g] = makeCanvas(size);
  const rand = mulberry32(53);
  const patch = valueNoise(size, 6, rand);
  paintPixels(g, size, (x, y) => {
    const k = 0.75 + patch(x, y) * 0.35 + (rand() - 0.5) * 0.2;
    return [clamp255(38 * k), clamp255(92 * k), clamp255(24 * k)];
  });
  const greens = ["#2f7a1e", "#3f9426", "#56a82e", "#6dbb38", "#8ccf45", "#245e17", "#a6dc58"];
  g.lineCap = "round";
  for (let n = 0; n < size * size * 0.06; n++) {
    const x = rand() * size;
    const y = rand() * size;
    const a = rand() * Math.PI * 2;
    const len = 3 + rand() * 7;
    const dx = Math.cos(a) * len;
    const dy = Math.sin(a) * len;
    const bend = (rand() - 0.5) * 4;
    g.strokeStyle = greens[Math.floor(rand() * greens.length)];
    g.lineWidth = 0.8 + rand() * 0.9;
    g.globalAlpha = 0.7 + rand() * 0.3;
    wrapped(size, x, y, 12, (ox, oy) => {
      g.beginPath();
      g.moveTo(x + ox, y + oy);
      g.quadraticCurveTo(x + ox + dx / 2 + bend, y + oy + dy / 2 - bend, x + ox + dx, y + oy + dy);
      g.stroke();
    });
  }
  g.globalAlpha = 1;
  return canvas;
};

// --- Corteza: fibras verticales con grietas oscuras
const drawBark = (size) => {
  const [canvas, g] = makeCanvas(size);
  const rand = mulberry32(71);
  const col = valueNoise(size, 24, rand);
  const knots = valueNoise(size, 5, rand);
  paintPixels(g, size, (x, y) => {
    // Ruido estirado en vertical: se muestrea con y comprimida
    const fiber = col(x, y * 0.08) * 0.5 + col(x * 2, y * 0.15 + 50) * 0.35;
    const k = 0.55 + fiber * 0.7 + (knots(x, y) - 0.5) * 0.2 + (rand() - 0.5) * 0.1;
    return [clamp255(110 * k), clamp255(78 * k), clamp255(62 * k)];
  });
  g.strokeStyle = "rgba(20, 10, 8, 0.75)";
  for (let n = 0; n < 34; n++) {
    const x = rand() * size;
    const y0 = rand() * size;
    const len = 30 + rand() * 120;
    g.lineWidth = 1 + rand() * 2.5;
    wrapped(size, x, y0, 40, (ox, oy) => {
      g.beginPath();
      let px = x + ox;
      g.moveTo(px, y0 + oy);
      for (let s = 8; s <= len; s += 8) {
        px += (rand() - 0.5) * 3;
        g.lineTo(px, y0 + oy + s);
      }
      g.stroke();
    });
  }
  return canvas;
};

// --- Follaje en escala de grises (el color lo pone cada instancia)
const drawLeaves = (size) => {
  const [canvas, g] = makeCanvas(size);
  const rand = mulberry32(89);
  g.fillStyle = "rgb(95, 95, 95)";
  g.fillRect(0, 0, size, size);
  for (let n = 0; n < 900; n++) {
    const x = rand() * size;
    const y = rand() * size;
    const a = rand() * Math.PI * 2;
    const l = 7 + rand() * 9;
    const w = l * (0.35 + rand() * 0.15);
    const v = 120 + rand() * 135;
    wrapped(size, x, y, 18, (ox, oy) => {
      g.save();
      g.translate(x + ox, y + oy);
      g.rotate(a);
      g.fillStyle = `rgb(${v * 0.55}, ${v * 0.55}, ${v * 0.55})`;
      g.beginPath();
      g.ellipse(1, 1.5, l, w, 0, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = `rgb(${v}, ${v}, ${v})`;
      g.beginPath();
      g.ellipse(0, 0, l, w, 0, 0, Math.PI * 2);
      g.fill();
      // Nervio central
      g.strokeStyle = `rgba(255, 255, 255, 0.35)`;
      g.lineWidth = 0.8;
      g.beginPath();
      g.moveTo(-l * 0.8, 0);
      g.lineTo(l * 0.8, 0);
      g.stroke();
      g.restore();
    });
  }
  return canvas;
};

const DRAW = {
  asphalt: [drawAsphalt, 512],
  sand: [drawSand, 512],
  pavers: [drawPavers, 512],
  grass: [drawGrass, 512],
  bark: [drawBark, 256],
  leaves: [drawLeaves, 256],
};

const cache = new Map();

// Textura repetible. `repeat` = [u, v] para geometrías con UV propias
// (troncos, copas); en el suelo la repetición la dan las UV en mundo.
export const getGroundTexture = (name, repeat = [1, 1]) => {
  const key = `${name}:${repeat.join("x")}`;
  if (!cache.has(key)) {
    const base = cache.get(name) ?? (() => {
      const [draw, size] = DRAW[name];
      const texture = new CanvasTexture(draw(size));
      texture.colorSpace = SRGBColorSpace;
      texture.wrapS = RepeatWrapping;
      texture.wrapT = RepeatWrapping;
      texture.anisotropy = 8;
      cache.set(name, texture);
      return texture;
    })();
    if (repeat[0] === 1 && repeat[1] === 1) {
      cache.set(key, base);
    } else {
      const texture = base.clone();
      texture.repeat.set(repeat[0], repeat[1]);
      texture.needsUpdate = true;
      cache.set(key, texture);
    }
  }
  return cache.get(key);
};

// UV en coordenadas de mundo (x, z) / `tile`: la textura mide `tile` unidades
// y continúa sin cortes entre piezas distintas del suelo
export const setWorldUV = (geometry, tile) => {
  const pos = geometry.attributes.position;
  const uv = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    uv[i * 2] = pos.getX(i) / tile;
    uv[i * 2 + 1] = pos.getZ(i) / tile;
  }
  geometry.setAttribute("uv", new Float32BufferAttribute(uv, 2));
  return geometry;
};

// Arena del fondo del mar, teñida de azul por el agua (fondo marino y foso)
let seaFloorMaterial = null;
export const getSeaFloorMaterial = () => {
  if (!seaFloorMaterial) {
    const map = getGroundTexture("sand");
    seaFloorMaterial = new MeshStandardMaterial({
      map,
      color: "#5f7fa0",
      emissiveMap: map,
      emissive: "#3a6a90",
      emissiveIntensity: 0.25,
      roughness: 1,
      metalness: 0,
      side: DoubleSide,
    });
  }
  return seaFloorMaterial;
};
