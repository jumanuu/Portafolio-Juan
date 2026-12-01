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

// Estilo maqueta: pocas manchas grandes y suaves en 2–3 tonos casi planos,
// poco ruido fino. Posteriza un valor 0..1 en `levels` tonos con bordes suaves.
const softSteps = (v, levels) => {
  const q = Math.max(0, Math.min(0.9999, v)) * levels;
  const base = Math.floor(q);
  const t = q - base;
  const k = Math.max(0, Math.min(1, (t - 0.35) / 0.3));
  return (base + k * k * (3 - 2 * k)) / levels;
};

// --- Asfalto: gris oscuro casi liso, con zonas gastadas y pocos granos
const drawAsphalt = (size) => {
  const [canvas, g] = makeCanvas(size);
  const rand = mulberry32(11);
  const big = valueNoise(size, 4, rand);
  const wear = valueNoise(size, 9, rand);
  paintPixels(g, size, (x, y) => {
    let v = 62 + (softSteps(big(x, y), 3) - 0.5) * 10 + Math.max(0, wear(x, y) - 0.62) * 40 + (rand() - 0.5) * 4;
    if (rand() < 0.012) v += 22; // grano claro, suave
    return [v, v, v * 1.03];
  });
  return canvas;
};

// --- Arena: beige cálido con sombras amplias y ondas suaves
const drawSand = (size) => {
  const [canvas, g] = makeCanvas(size);
  const rand = mulberry32(23);
  const shade = valueNoise(size, 3, rand);
  const warp = valueNoise(size, 4, rand);
  paintPixels(g, size, (x, y) => {
    const wave = Math.sin(Math.PI * 2 * ((y + x * 0.35) / size) * 3 + warp(x, y) * 4);
    let k = 0.94 + softSteps(shade(x, y), 3) * 0.12 + Math.max(0, wave) * 0.04 + (rand() - 0.5) * 0.03;
    if (rand() < 0.004) k *= 0.9; // algún grano
    return [clamp255(212 * k), clamp255(178 * k), clamp255(128 * k)];
  });
  return canvas;
};

// --- Adoquines: losas grandes de tono uniforme con juntas finas
const drawPavers = (size) => {
  const [canvas, g] = makeCanvas(size);
  const rand = mulberry32(37);
  const cells = 8;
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
  ];
  g.fillStyle = "#6a6a6e";
  g.fillRect(0, 0, size, size);
  for (let j = 0; j < cells; j++) {
    for (let i = 0; i < cells; i++) {
      if (taken[j * cells + i]) continue;
      const options = shapes.filter(([w, h]) => free(i, j, w, h));
      const [w, h] = options[Math.floor(rand() * options.length)];
      for (let a = 0; a < w; a++) for (let b = 0; b < h; b++) taken[(j + b) * cells + i + a] = 1;
      const v = 142 + rand() * 18;
      const x = i * cell + 1;
      const y = j * cell + 1;
      const pw = w * cell - 2;
      const ph = h * cell - 2;
      // Degradado suave en cada losa (luz arriba a la izquierda)
      const grad = g.createLinearGradient(x, y, x + pw, y + ph);
      grad.addColorStop(0, `rgb(${v + 8}, ${v + 8}, ${v + 10})`);
      grad.addColorStop(1, `rgb(${v - 8}, ${v - 8}, ${v - 6})`);
      g.fillStyle = grad;
      g.fillRect(x, y, pw, ph);
    }
  }
  const blotch = valueNoise(size, 5, rand);
  paintPixels(g, size, (x, y, r, gr, b) => {
    const k = 0.96 + softSteps(blotch(x, y), 3) * 0.08;
    return [clamp255(r * k), clamp255(gr * k), clamp255(b * k)];
  });
  return canvas;
};

// --- Césped: manchas grandes en 3 verdes y matas sueltas más claras
const drawGrass = (size) => {
  const [canvas, g] = makeCanvas(size);
  const rand = mulberry32(53);
  const patch = valueNoise(size, 4, rand);
  const detail = valueNoise(size, 12, rand);
  paintPixels(g, size, (x, y) => {
    const k = 0.8 + softSteps(patch(x, y) * 0.8 + detail(x, y) * 0.2, 3) * 0.32 + (rand() - 0.5) * 0.03;
    return [clamp255(60 * k), clamp255(122 * k), clamp255(38 * k)];
  });
  // Matas: grupos de briznas cortas y gruesas
  const greens = ["#78b545", "#8cc653", "#a3d461", "#5f9a36"];
  g.lineCap = "round";
  for (let n = 0; n < size * size * 0.0009; n++) {
    const cx = rand() * size;
    const cy = rand() * size;
    const color = greens[Math.floor(rand() * greens.length)];
    const blades = 3 + Math.floor(rand() * 4);
    for (let b = 0; b < blades; b++) {
      const a = -Math.PI / 2 + (rand() - 0.5) * 1.4;
      const len = 4 + rand() * 5;
      const x = cx + (rand() - 0.5) * 5;
      const y = cy + (rand() - 0.5) * 3;
      g.strokeStyle = color;
      g.lineWidth = 1.6 + rand() * 1.2;
      g.globalAlpha = 0.55 + rand() * 0.3;
      wrapped(size, x, y, 12, (ox, oy) => {
        g.beginPath();
        g.moveTo(x + ox, y + oy);
        g.lineTo(x + ox + Math.cos(a) * len, y + oy + Math.sin(a) * len);
        g.stroke();
      });
    }
  }
  g.globalAlpha = 1;
  return canvas;
};

// --- Prado de maqueta (isla de los dinosaurios): manchas amplias de 3 verdes
// pastel casi planos, briznas muy suaves y alguna florecita. Sin puntos oscuros.
const drawMeadow = (size) => {
  const [canvas, g] = makeCanvas(size);
  const rand = mulberry32(61);
  const broad = valueNoise(size, 3, rand);
  const mid = valueNoise(size, 6, rand);
  const tones = [
    [126, 174, 94], // verde fresco
    [141, 188, 101], // verde medio
    [158, 200, 110], // verde claro amarillento
  ];
  const mix = (a, b, t) => a + (b - a) * t;
  paintPixels(g, size, (x, y) => {
    const t = softSteps(broad(x, y) * 0.65 + mid(x, y) * 0.35, 3) * 2; // 0..2
    const i = Math.min(1, Math.floor(t));
    const f = t - i;
    const n = 1 + (rand() - 0.5) * 0.025;
    return [0, 1, 2].map((c) => clamp255(mix(tones[i][c], tones[i + 1][c], f) * n));
  });
  // Matas de trébol: manchas suaves un poco más frescas
  for (let n = 0; n < 26; n++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 14 + rand() * 26;
    wrapped(size, x, y, r, (ox, oy) => {
      const grad = g.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, r);
      grad.addColorStop(0, "rgba(96, 152, 80, 0.16)");
      grad.addColorStop(1, "rgba(96, 152, 80, 0)");
      g.fillStyle = grad;
      g.beginPath();
      g.arc(x + ox, y + oy, r, 0, Math.PI * 2);
      g.fill();
    });
  }
  // Briznas cortas y claras, apenas visibles
  g.lineCap = "round";
  for (let n = 0; n < size * size * 0.0005; n++) {
    const cx = rand() * size;
    const cy = rand() * size;
    g.strokeStyle = rand() < 0.5 ? "#c4e48a" : "#a9d47a";
    g.globalAlpha = 0.22 + rand() * 0.18;
    g.lineWidth = 1.4;
    for (let b = 0; b < 3; b++) {
      const a = -Math.PI / 2 + (rand() - 0.5) * 1.2;
      const len = 3 + rand() * 3;
      const x = cx + (rand() - 0.5) * 4;
      wrapped(size, x, cy, 8, (ox, oy) => {
        g.beginPath();
        g.moveTo(x + ox, cy + oy);
        g.lineTo(x + ox + Math.cos(a) * len, cy + oy + Math.sin(a) * len);
        g.stroke();
      });
    }
  }
  // Florecitas pastel
  const petals = ["#fff6d8", "#ffe28a", "#ffc7d9", "#e6d8ff"];
  for (let n = 0; n < 34; n++) {
    const x = rand() * size;
    const y = rand() * size;
    g.fillStyle = petals[Math.floor(rand() * petals.length)];
    g.globalAlpha = 0.75;
    const r = 1.2 + rand() * 0.8;
    wrapped(size, x, y, 3, (ox, oy) => {
      g.beginPath();
      g.arc(x + ox, y + oy, r, 0, Math.PI * 2);
      g.fill();
    });
  }
  g.globalAlpha = 1;
  return canvas;
};

// --- Corteza: bandas verticales suaves y unas pocas grietas
const drawBark = (size) => {
  const [canvas, g] = makeCanvas(size);
  const rand = mulberry32(71);
  const col = valueNoise(size, 12, rand);
  paintPixels(g, size, (x, y) => {
    const fiber = col(x, y * 0.06);
    const k = 0.78 + softSteps(fiber, 3) * 0.32 + (rand() - 0.5) * 0.03;
    return [clamp255(118 * k), clamp255(86 * k), clamp255(68 * k)];
  });
  g.strokeStyle = "rgba(40, 22, 16, 0.45)";
  for (let n = 0; n < 14; n++) {
    const x = rand() * size;
    const y0 = rand() * size;
    const len = 40 + rand() * 100;
    g.lineWidth = 1.5 + rand() * 1.5;
    wrapped(size, x, y0, 40, (ox, oy) => {
      g.beginPath();
      let px = x + ox;
      g.moveTo(px, y0 + oy);
      for (let s = 10; s <= len; s += 10) {
        px += (rand() - 0.5) * 2;
        g.lineTo(px, y0 + oy + s);
      }
      g.stroke();
    });
  }
  return canvas;
};

// --- Follaje en escala de grises (el color lo pone cada instancia): manchas
// redondas y suaves, como copas de maqueta
const drawLeaves = (size) => {
  const [canvas, g] = makeCanvas(size);
  const rand = mulberry32(89);
  g.fillStyle = "rgb(150, 150, 150)";
  g.fillRect(0, 0, size, size);
  for (let n = 0; n < 160; n++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 10 + rand() * 18;
    const v = 150 + rand() * 90;
    wrapped(size, x, y, r + 2, (ox, oy) => {
      // Sombra abajo a la derecha y luz arriba a la izquierda
      const shadow = g.createRadialGradient(x + ox + 3, y + oy + 4, 0, x + ox + 3, y + oy + 4, r);
      shadow.addColorStop(0, "rgba(70, 70, 70, 0.5)");
      shadow.addColorStop(1, "rgba(70, 70, 70, 0)");
      g.fillStyle = shadow;
      g.beginPath();
      g.arc(x + ox + 3, y + oy + 4, r, 0, Math.PI * 2);
      g.fill();
      const lit = g.createRadialGradient(x + ox - r * 0.3, y + oy - r * 0.3, 0, x + ox, y + oy, r);
      lit.addColorStop(0, `rgba(${v}, ${v}, ${v}, 0.95)`);
      lit.addColorStop(1, `rgba(${v * 0.75}, ${v * 0.75}, ${v * 0.75}, 0)`);
      g.fillStyle = lit;
      g.beginPath();
      g.arc(x + ox, y + oy, r, 0, Math.PI * 2);
      g.fill();
    });
  }
  return canvas;
};

const DRAW = {
  asphalt: [drawAsphalt, 512],
  sand: [drawSand, 512],
  pavers: [drawPavers, 512],
  grass: [drawGrass, 512],
  meadow: [drawMeadow, 512],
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

// Arena del fondo del mar, teñida de azul por el agua (fondo marino y foso).
// Cuanto más hondo, más oscura y azul: así se leen los cañones y las fosas.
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
    seaFloorMaterial.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader
        .replace("#include <common>", "#include <common>\nvarying float vDepthY;")
        .replace("#include <project_vertex>", "#include <project_vertex>\nvDepthY = (modelMatrix * vec4(transformed, 1.0)).y;");
      shader.fragmentShader = shader.fragmentShader
        .replace("#include <common>", "#include <common>\nvarying float vDepthY;")
        .replace(
          "#include <opaque_fragment>",
          `#include <opaque_fragment>
          float deep = 1.0 - smoothstep(-15.0, -2.0, vDepthY);
          gl_FragColor.rgb *= mix(vec3(1.0), vec3(0.22, 0.3, 0.5), deep);`
        );
    };
    seaFloorMaterial.customProgramCacheKey = () => "seaFloorDepth";
  }
  return seaFloorMaterial;
};
