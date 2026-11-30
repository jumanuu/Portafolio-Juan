import { CanvasTexture, SRGBColorSpace } from "three";

// Carteles neón verticales dibujados en canvas (sin imágenes externas). Cada
// cartel de la isla usa un diseño distinto: ilustración central, katakana o
// logo grande, una lista corta de palabras y franjas diagonales.
// Se dibuja en un lienzo lógico de 256 x 416 a doble resolución.
const W = 256;
const H = 416;
const RES = 2;
const JP_FONT = '"Yu Gothic", "Meiryo", "Hiragino Sans", "Noto Sans JP", sans-serif';
const LATIN_FONT = '"Arial Black", "Segoe UI Black", "Segoe UI", sans-serif';

// ---------------------------------------------------------------------------
// Ayudas de dibujo

const gradient = (g, stops, x0 = 0, y0 = 0, x1 = 0, y1 = H) => {
  const grad = g.createLinearGradient(x0, y0, x1, y1);
  stops.forEach((c, i) => grad.addColorStop(i / (stops.length - 1), c));
  return grad;
};

const background = (g, stops) => {
  g.fillStyle = gradient(g, stops);
  g.fillRect(0, 0, W, H);
};

const radialGlow = (g, x, y, r, color, alpha = 0.6) => {
  const grad = g.createRadialGradient(x, y, 0, x, y, r);
  grad.addColorStop(0, color);
  grad.addColorStop(1, "rgba(0,0,0,0)");
  g.save();
  g.globalAlpha = alpha;
  g.fillStyle = grad;
  g.fillRect(x - r, y - r, r * 2, r * 2);
  g.restore();
};

const stripes = (g, color, alpha = 0.16, step = 22, width = 6) => {
  g.save();
  g.globalAlpha = alpha;
  g.strokeStyle = color;
  g.lineWidth = width;
  for (let x = -H; x < W + H; x += step) {
    g.beginPath();
    g.moveTo(x, H);
    g.lineTo(x + H * 0.6, 0);
    g.stroke();
  }
  g.restore();
};

// Franjas anchas en diagonal (estilo bebida energética)
const bands = (g, color, alpha = 0.55) => {
  g.save();
  g.globalAlpha = alpha;
  g.fillStyle = color;
  [
    [150, 40],
    [215, 18],
    [330, 30],
  ].forEach(([y, h]) => {
    g.beginPath();
    g.moveTo(0, y + 70);
    g.lineTo(W, y - 40);
    g.lineTo(W, y - 40 + h);
    g.lineTo(0, y + 70 + h);
    g.fill();
  });
  g.restore();
};

const rain = (g, color, count = 60, alpha = 0.25) => {
  g.save();
  g.globalAlpha = alpha;
  g.strokeStyle = color;
  g.lineWidth = 1;
  for (let i = 0; i < count; i++) {
    const x = (i * 53) % W;
    const y = (i * 97) % H;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x, y + 10 + (i % 4) * 6);
    g.stroke();
  }
  g.restore();
};

const skyline = (g, y, color, seed = 1, alpha = 1) => {
  g.save();
  g.globalAlpha = alpha;
  g.fillStyle = color;
  let x = 0;
  let s = seed;
  while (x < W) {
    s = (s * 9301 + 49297) % 233280;
    const w = 12 + (s % 22);
    const h = 30 + (s % 90);
    g.fillRect(x, y - h, w - 2, H - y + h);
    x += w;
  }
  g.restore();
};

const glowText = (g, text, x, y, size, color, { font = LATIN_FONT, align = "center", weight = 900, blur = 0.35, white = 0.85 } = {}) => {
  g.save();
  g.font = `${weight} ${size}px ${font}`;
  g.textAlign = align;
  g.textBaseline = "middle";
  g.shadowColor = color;
  g.shadowBlur = size * blur;
  g.fillStyle = color;
  g.fillText(text, x, y);
  g.fillText(text, x, y);
  g.shadowBlur = 0;
  g.globalAlpha = white;
  g.fillStyle = "#ffffff";
  g.fillText(text, x, y);
  g.restore();
};

// Texto con contorno neón (sin relleno blanco), como los logos de tubo
const tubeText = (g, text, x, y, size, color, { font = LATIN_FONT, align = "center", italic = false } = {}) => {
  g.save();
  g.font = `${italic ? "italic " : ""}900 ${size}px ${font}`;
  g.textAlign = align;
  g.textBaseline = "middle";
  g.shadowColor = color;
  g.shadowBlur = size * 0.4;
  g.lineWidth = Math.max(2, size * 0.06);
  g.strokeStyle = color;
  g.strokeText(text, x, y);
  g.fillStyle = color;
  g.globalAlpha = 0.35;
  g.fillText(text, x, y);
  g.globalAlpha = 1;
  g.shadowBlur = 0;
  g.lineWidth = Math.max(1, size * 0.025);
  g.strokeStyle = "#ffffff";
  g.strokeText(text, x, y);
  g.restore();
};

const verticalText = (g, text, x, y, size, color) => {
  [...text].forEach((ch, i) => glowText(g, ch, x, y + i * size * 1.05, size, color, { font: JP_FONT }));
};

// Lista de palabras (como "DEPLOY / SCALE / AUTOMATE") con una línea debajo
const wordList = (g, words, x, y, size, color, { align = "left", box = false } = {}) => {
  g.save();
  const lineH = size * 1.35;
  if (box) {
    g.fillStyle = "rgba(8, 4, 18, 0.72)";
    g.fillRect(x - 10, y - size, size * 5.4, lineH * words.length + size * 1.6);
  }
  words.forEach((w, i) => glowText(g, w, x, y + i * lineH, size, color, { align, weight: 700, blur: 0.25, white: 0.95 }));
  g.strokeStyle = color;
  g.lineWidth = 2;
  g.shadowColor = color;
  g.shadowBlur = 6;
  const ly = y + words.length * lineH - size * 0.2;
  g.beginPath();
  if (align === "right") {
    g.moveTo(x, ly);
    g.lineTo(x - size * 2.5, ly);
  } else {
    g.moveTo(x, ly);
    g.lineTo(x + size * 2.5, ly);
  }
  g.stroke();
  g.restore();
};

// Marcas "////"
const slashes = (g, x, y, color, n = 4) => {
  g.save();
  g.fillStyle = color;
  for (let i = 0; i < n; i++) {
    g.beginPath();
    g.moveTo(x + i * 11, y + 12);
    g.lineTo(x + i * 11 + 6, y);
    g.lineTo(x + i * 11 + 11, y);
    g.lineTo(x + i * 11 + 5, y + 12);
    g.fill();
  }
  g.restore();
};

const neonStroke = (g, color, width, blur = 12) => {
  g.strokeStyle = color;
  g.lineWidth = width;
  g.shadowColor = color;
  g.shadowBlur = blur;
};

// Marco interior con esquinas recortadas
const frame = (g, color) => {
  g.save();
  neonStroke(g, color, 6, 14);
  const c = 18;
  g.beginPath();
  g.moveTo(6 + c, 6);
  g.lineTo(W - 6, 6);
  g.lineTo(W - 6, H - 6 - c);
  g.lineTo(W - 6 - c, H - 6);
  g.lineTo(6, H - 6);
  g.lineTo(6, 6 + c);
  g.closePath();
  g.stroke();
  g.globalAlpha = 0.5;
  g.lineWidth = 1.5;
  g.strokeRect(16, 16, W - 32, H - 32);
  g.restore();
};

// Gato de líneas (cabeza con orejas, ojos y bigotes)
const catFace = (g, cx, cy, s, color) => {
  g.save();
  neonStroke(g, color, 3 * s, 10);
  g.beginPath();
  g.moveTo(cx - 26 * s, cy + 6 * s);
  g.lineTo(cx - 22 * s, cy - 26 * s);
  g.lineTo(cx - 8 * s, cy - 14 * s);
  g.quadraticCurveTo(cx, cy - 17 * s, cx + 8 * s, cy - 14 * s);
  g.lineTo(cx + 22 * s, cy - 26 * s);
  g.lineTo(cx + 26 * s, cy + 6 * s);
  g.quadraticCurveTo(cx + 24 * s, cy + 26 * s, cx, cy + 27 * s);
  g.quadraticCurveTo(cx - 24 * s, cy + 26 * s, cx - 26 * s, cy + 6 * s);
  g.stroke();
  g.beginPath();
  g.moveTo(cx - 13 * s, cy + 1 * s);
  g.quadraticCurveTo(cx - 9 * s, cy - 4 * s, cx - 5 * s, cy + 1 * s);
  g.moveTo(cx + 5 * s, cy + 1 * s);
  g.quadraticCurveTo(cx + 9 * s, cy - 4 * s, cx + 13 * s, cy + 1 * s);
  [-1, 1].forEach((d) => {
    g.moveTo(cx + d * 12 * s, cy + 12 * s);
    g.lineTo(cx + d * 34 * s, cy + 8 * s);
    g.moveTo(cx + d * 12 * s, cy + 16 * s);
    g.lineTo(cx + d * 34 * s, cy + 18 * s);
  });
  g.stroke();
  g.restore();
};

const bolt = (g, cx, cy, s, fill, glow) => {
  g.save();
  g.shadowColor = glow;
  g.shadowBlur = 24 * s;
  g.fillStyle = fill;
  g.beginPath();
  g.moveTo(cx + 10 * s, cy - 50 * s);
  g.lineTo(cx - 22 * s, cy + 6 * s);
  g.lineTo(cx - 2 * s, cy + 6 * s);
  g.lineTo(cx - 12 * s, cy + 50 * s);
  g.lineTo(cx + 24 * s, cy - 10 * s);
  g.lineTo(cx + 4 * s, cy - 10 * s);
  g.closePath();
  g.fill();
  g.restore();
};

const roundRect = (g, x, y, w, h, r) => {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
};

// Generador pseudoaleatorio fijo para detalles (gotas, estrellas)
const seeded = (seed) => () => {
  seed = (seed * 16807) % 2147483647;
  return seed / 2147483647;
};

// ---------------------------------------------------------------------------
// Diseños. `color` es el del borde neón del marco 3D.

const DESIGNS = {
  ramen: {
    color: "#ff2bd6",
    draw: (g) => {
      background(g, ["#3a0838", "#24062e", "#12041f"]);
      skyline(g, 250, "#2a0a3a", 3, 0.9);
      rain(g, "#ff7ae6", 40, 0.15);
      glowText(g, "ラーメン", W / 2, 58, 50, "#ff2bd6", { font: JP_FONT });
      glowText(g, "NEO RAMEN", W / 2, 108, 26, "#ff7ae6", { weight: 800, blur: 0.25 });
      // Vapor
      g.save();
      neonStroke(g, "rgba(150, 190, 255, 0.55)", 6, 18);
      [
        [100, 230],
        [125, 215],
      ].forEach(([x, y]) => {
        g.beginPath();
        g.moveTo(x, y);
        g.bezierCurveTo(x - 25, y - 30, x + 25, y - 50, x, y - 85);
        g.stroke();
      });
      g.restore();
      // Fideos subiendo hacia los palillos
      g.save();
      neonStroke(g, "#ffb347", 3, 8);
      for (let i = 0; i < 6; i++) {
        g.beginPath();
        g.moveTo(150 + i * 5, 290);
        g.bezierCurveTo(140 + i * 6, 250, 175 + i * 3, 220, 168 + i * 4, 168);
        g.stroke();
      }
      neonStroke(g, "#c98b5a", 5, 4);
      g.beginPath();
      g.moveTo(130, 168);
      g.lineTo(244, 140);
      g.moveTo(132, 178);
      g.lineTo(246, 156);
      g.stroke();
      g.restore();
      // Cuenco
      g.save();
      g.fillStyle = gradient(g, ["#2a0a30", "#0c0414"], 0, 290, 0, 380);
      g.beginPath();
      g.moveTo(52, 292);
      g.bezierCurveTo(60, 370, 110, 382, 150, 382);
      g.bezierCurveTo(190, 382, 240, 370, 248, 292);
      g.closePath();
      g.fill();
      neonStroke(g, "#ff2bd6", 3, 14);
      g.stroke();
      g.fillStyle = gradient(g, ["#ff9a3d", "#c2502a"], 0, 282, 0, 302);
      g.beginPath();
      g.ellipse(150, 292, 98, 16, 0, 0, Math.PI * 2);
      g.fill();
      g.stroke();
      g.fillStyle = "#fff1dc";
      g.beginPath();
      g.ellipse(115, 289, 13, 8, -0.2, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = "#ffb347";
      g.beginPath();
      g.arc(115, 289, 4, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = "#39ff88";
      [
        [175, 290],
        [190, 286],
        [200, 294],
      ].forEach(([x, y]) => g.fillRect(x, y, 6, 3));
      g.restore();
      catFace(g, 150, 340, 0.62, "#ff7ae6");
      wordList(g, ["RAMEN", "SUSHI", "DRINKS", "24/7"], 24, 330, 14, "#ffffff", { box: true });
      slashes(g, 22, 392, "#ff2bd6");
    },
  },

  orbital: {
    color: "#00c8ff",
    draw: (g) => {
      background(g, ["#06122e", "#0a1a48", "#2a0a5a"]);
      rain(g, "#5ad8ff", 70, 0.2);
      // Planeta con anillo
      g.save();
      neonStroke(g, "#5ad8ff", 3, 14);
      g.beginPath();
      g.arc(52, 58, 22, 0, Math.PI * 2);
      g.stroke();
      g.beginPath();
      g.ellipse(52, 58, 38, 10, -0.35, 0, Math.PI * 2);
      g.stroke();
      g.restore();
      glowText(g, "ORBITAL", 168, 50, 32, "#5ad8ff", { blur: 0.3 });
      glowText(g, "CLOUD", 128, 84, 22, "#9fe8ff", { align: "left", weight: 800, blur: 0.2 });
      // Servidores apilados flotando
      const slab = (y, tint) => {
        const x = 150;
        const w = 66;
        const d = 26;
        g.save();
        g.fillStyle = gradient(g, [tint, "#140a3a"], 0, y - d, 0, y + 26);
        g.beginPath();
        g.moveTo(x - w, y);
        g.lineTo(x, y - d);
        g.lineTo(x + w, y);
        g.lineTo(x + w, y + 18);
        g.lineTo(x, y + 18 + d);
        g.lineTo(x - w, y + 18);
        g.closePath();
        g.fill();
        neonStroke(g, "#7df9ff", 2, 10);
        g.stroke();
        g.beginPath();
        g.moveTo(x - w, y);
        g.lineTo(x, y + d);
        g.lineTo(x + w, y);
        g.moveTo(x, y + d);
        g.lineTo(x, y + 18 + d);
        g.stroke();
        g.fillStyle = "#7df9ff";
        for (let i = 0; i < 5; i++) g.fillRect(x - w + 12 + i * 9, y + 8 + i * 3.6, 5, 3);
        g.restore();
      };
      radialGlow(g, 150, 220, 110, "#3a6aff", 0.5);
      slab(270, "#3a2aff");
      slab(222, "#5a3aff");
      slab(174, "#2a8aff");
      g.save();
      neonStroke(g, "#5ad8ff", 2, 10);
      g.beginPath();
      g.ellipse(150, 240, 112, 26, -0.12, 0, Math.PI * 2);
      g.stroke();
      g.restore();
      // Ciudad sobre las nubes
      g.save();
      neonStroke(g, "#5ad8ff", 1.5, 6);
      let x = 70;
      [40, 62, 34, 80, 52, 70, 44, 58].forEach((h, i) => {
        g.strokeRect(x, 352 - h, 12 + (i % 3) * 3, h);
        x += 18;
      });
      g.restore();
      g.save();
      g.fillStyle = gradient(g, ["#c8b4ff", "#6a4aff"], 0, 340, 0, 410);
      [
        [70, 380, 30],
        [110, 368, 34],
        [160, 375, 36],
        [210, 365, 32],
        [245, 382, 26],
        [30, 392, 26],
      ].forEach(([cx, cy, r]) => {
        g.beginPath();
        g.arc(cx, cy, r, 0, Math.PI * 2);
        g.fill();
      });
      g.restore();
      wordList(g, ["DEPLOY", "SCALE", "AUTOMATE"], 26, 140, 14, "#ffffff");
    },
  },

  volt: {
    color: "#c04dff",
    draw: (g) => {
      background(g, ["#1a0630", "#2a0848", "#12041f"]);
      bands(g, "#c02aff", 0.5);
      const rand = seeded(7);
      bolt(g, 50, 62, 0.75, "#e0a8ff", "#c04dff");
      tubeText(g, "VOLT", 150, 60, 52, "#c04dff", { italic: true });
      glowText(g, "ENERGY", 178, 104, 20, "#e0a8ff", { weight: 800, blur: 0.25 });
      // Lata inclinada
      g.save();
      g.translate(118, 262);
      g.rotate(-0.38);
      radialGlow(g, 0, 0, 110, "#c02aff", 0.45);
      g.fillStyle = gradient(g, ["#3a3a4a", "#0a0a12", "#2a2a38"], -38, 0, 38, 0);
      roundRect(g, -38, -88, 76, 176, 14);
      g.fill();
      neonStroke(g, "#d070ff", 3, 16);
      g.stroke();
      g.fillStyle = "#8a8aa0";
      g.fillRect(-34, -92, 68, 8);
      bolt(g, 0, 4, 0.75, "#ff6af0", "#ff2bd6");
      g.restore();
      // Salpicaduras
      g.save();
      g.fillStyle = "#ff6af0";
      g.shadowColor = "#ff2bd6";
      g.shadowBlur = 8;
      for (let i = 0; i < 30; i++) {
        const a = rand() * Math.PI * 2;
        const r = 50 + rand() * 60;
        g.beginPath();
        g.arc(90 + Math.cos(a) * r, 350 + Math.sin(a) * r * 0.35, 1.5 + rand() * 3, 0, Math.PI * 2);
        g.fill();
      }
      g.restore();
      wordList(g, ["BOOST", "FOCUS", "CREATE"], 236, 300, 15, "#ffffff", { align: "right" });
    },
  },

  cyber: {
    color: "#ff2bd6",
    draw: (g) => {
      background(g, ["#ff2bd6", "#7a1fd6", "#1a0640"]);
      stripes(g, "#ffffff", 0.1);
      radialGlow(g, 100, 200, 120, "#00f0ff", 0.35);
      g.fillStyle = "rgba(10, 2, 30, 0.88)";
      g.beginPath();
      g.ellipse(98, 190, 62, 74, 0, 0, Math.PI * 2);
      g.fill();
      g.fillRect(70, 240, 58, 80);
      g.beginPath();
      g.moveTo(30, 360);
      g.quadraticCurveTo(100, 290, 180, 360);
      g.fill();
      g.save();
      neonStroke(g, "#00f0ff", 3, 10);
      g.beginPath();
      g.moveTo(52, 182);
      g.lineTo(146, 182);
      g.stroke();
      g.lineWidth = 1.5;
      for (let i = 0; i < 5; i++) {
        g.beginPath();
        g.moveTo(70 + i * 14, 210);
        g.lineTo(70 + i * 14, 240 + (i % 2) * 20);
        g.lineTo(84 + i * 14, 255 + (i % 2) * 20);
        g.stroke();
      }
      g.restore();
      verticalText(g, "サイバー", 214, 70, 42, "#ffe1fb");
      glowText(g, "CYBER", W / 2, 386, 40, "#00f0ff");
      glowText(g, "NEO CITY 2099", 90, 40, 15, "#ffffff", { weight: 700 });
    },
  },

  future: {
    color: "#ff8a3d",
    draw: (g) => {
      background(g, ["#2a0a4a", "#c2187a", "#ff8a3d"]);
      radialGlow(g, W / 2, 220, 140, "#ffe14d", 0.4);
      g.fillStyle = gradient(g, ["#ffe14d", "#ff2bd6"], 0, 138, 0, 300);
      g.beginPath();
      g.arc(W / 2, 220, 82, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = "#c2187a";
      for (let i = 0; i < 6; i++) g.fillRect(40, 230 + i * 12, W - 80, 3 + i);
      skyline(g, 300, "#12041f", 11);
      g.fillStyle = "#ffe14d";
      for (let i = 0; i < 50; i++) g.fillRect(8 + ((i * 37) % 240), 250 + ((i * 53) % 150), 3, 4);
      glowText(g, "未来", W / 2, 76, 78, "#fff1a8", { font: JP_FONT });
      glowText(g, "FUTURE", W / 2, 148, 30, "#ffffff");
    },
  },

  neonCat: {
    color: "#00f0ff",
    draw: (g) => {
      background(g, ["#00a8ff", "#2a3aff", "#3a0a6a"]);
      stripes(g, "#ffffff", 0.12);
      radialGlow(g, W / 2, 230, 120, "#ff2bd6", 0.4);
      catFace(g, W / 2, 232, 2.1, "#ffffff");
      g.fillStyle = "#ff2bd6";
      g.shadowColor = "#ff2bd6";
      g.shadowBlur = 14;
      g.beginPath();
      g.ellipse(W / 2 - 19, 230, 7, 10, 0, 0, Math.PI * 2);
      g.ellipse(W / 2 + 19, 230, 7, 10, 0, 0, Math.PI * 2);
      g.fill();
      g.shadowBlur = 0;
      glowText(g, "ネオン", W / 2, 78, 58, "#ffe1fb", { font: JP_FONT });
      glowText(g, "NEON CAT", W / 2, 360, 32, "#ffffff");
      glowText(g, "CAFÉ · BAR · 24H", W / 2, 392, 13, "#7df9ff", { weight: 700 });
    },
  },

  synth: {
    color: "#ff6a3d",
    draw: (g) => {
      background(g, ["#12041f", "#6a0a5a", "#ff6a3d"]);
      // Suelo en rejilla
      g.save();
      neonStroke(g, "#ff2bd6", 1.5, 6);
      for (let i = 0; i < 8; i++) {
        const y = 330 + i * i * 1.6;
        g.beginPath();
        g.moveTo(0, y);
        g.lineTo(W, y);
        g.stroke();
      }
      for (let i = -6; i <= 6; i++) {
        g.beginPath();
        g.moveTo(W / 2 + i * 8, 330);
        g.lineTo(W / 2 + i * 60, H);
        g.stroke();
      }
      g.restore();
      // Ecualizador
      const levels = [40, 70, 110, 90, 140, 120, 80, 130, 60, 100, 50];
      levels.forEach((h, i) => {
        const x = 26 + i * 19;
        g.fillStyle = gradient(g, ["#ffe14d", "#ff2bd6"], 0, 320 - h, 0, 320);
        g.shadowColor = "#ff2bd6";
        g.shadowBlur = 10;
        for (let y = 316; y > 320 - h; y -= 9) g.fillRect(x, y, 14, 6);
      });
      g.shadowBlur = 0;
      // Casete
      g.save();
      g.fillStyle = "rgba(10, 4, 20, 0.85)";
      roundRect(g, 58, 120, 140, 70, 8);
      g.fill();
      neonStroke(g, "#00f0ff", 2.5, 10);
      g.stroke();
      [100, 156].forEach((x) => {
        g.beginPath();
        g.arc(x, 155, 13, 0, Math.PI * 2);
        g.stroke();
      });
      g.strokeRect(84, 170, 88, 12);
      g.restore();
      glowText(g, "シンセ", W / 2, 54, 48, "#ffe1fb", { font: JP_FONT });
      glowText(g, "SYNTH WAVE", W / 2, 96, 24, "#ff9a5a");
      glowText(g, "FM 88.8", W / 2, 392, 18, "#ffffff", { weight: 800 });
    },
  },

  holoDrive: {
    color: "#00f0ff",
    draw: (g) => {
      background(g, ["#021a2a", "#04384a", "#0a1030"]);
      rain(g, "#7df9ff", 50, 0.2);
      // Carretera en perspectiva
      g.save();
      g.fillStyle = "rgba(0, 0, 0, 0.5)";
      g.beginPath();
      g.moveTo(W / 2 - 10, 210);
      g.lineTo(W / 2 + 10, 210);
      g.lineTo(W + 40, H);
      g.lineTo(-40, H);
      g.fill();
      neonStroke(g, "#00f0ff", 2.5, 10);
      g.beginPath();
      g.moveTo(W / 2 - 10, 210);
      g.lineTo(-40, H);
      g.moveTo(W / 2 + 10, 210);
      g.lineTo(W + 40, H);
      g.stroke();
      g.strokeStyle = "#ffffff";
      for (let i = 0; i < 5; i++) {
        const y = 230 + i * i * 9;
        g.beginPath();
        g.moveTo(W / 2, y);
        g.lineTo(W / 2, y + 6 + i * 3);
        g.stroke();
      }
      g.restore();
      // Coche (silueta en cuña) con luces traseras
      g.save();
      g.fillStyle = "#06121a";
      g.beginPath();
      g.moveTo(70, 340);
      g.lineTo(90, 300);
      g.lineTo(166, 300);
      g.lineTo(188, 340);
      g.lineTo(190, 360);
      g.lineTo(66, 360);
      g.closePath();
      g.fill();
      neonStroke(g, "#7df9ff", 2, 10);
      g.stroke();
      g.fillStyle = "#ff3a5a";
      g.shadowColor = "#ff3a5a";
      g.shadowBlur = 16;
      g.fillRect(74, 336, 40, 6);
      g.fillRect(142, 336, 40, 6);
      g.restore();
      radialGlow(g, 128, 370, 80, "#00f0ff", 0.4);
      glowText(g, "ホロ", 64, 70, 46, "#d9fdff", { font: JP_FONT });
      tubeText(g, "HOLO", 178, 58, 34, "#00f0ff");
      tubeText(g, "DRIVE", 178, 96, 28, "#00f0ff");
      wordList(g, ["RENT", "RIDE", "RACE"], 26, 140, 14, "#ffffff");
    },
  },

  arcade: {
    color: "#39ff88",
    draw: (g) => {
      background(g, ["#0a2a1a", "#1a0a3a", "#12041f"]);
      // Rejilla de píxeles al fondo
      g.save();
      g.globalAlpha = 0.12;
      g.fillStyle = "#39ff88";
      for (let x = 0; x < W; x += 8) g.fillRect(x, 0, 1, H);
      for (let y = 0; y < H; y += 8) g.fillRect(0, y, W, 1);
      g.restore();
      // Invasor de píxeles
      const invader = [
        "..X.....X..",
        "...X...X...",
        "..XXXXXXX..",
        ".XX.XXX.XX.",
        "XXXXXXXXXXX",
        "X.XXXXXXX.X",
        "X.X.....X.X",
        "...XX.XX...",
      ];
      const px = 14;
      const ox = W / 2 - (invader[0].length * px) / 2;
      g.save();
      g.fillStyle = "#39ff88";
      g.shadowColor = "#39ff88";
      g.shadowBlur = 14;
      invader.forEach((row, r) =>
        [...row].forEach((c, k) => {
          if (c === "X") g.fillRect(ox + k * px, 150 + r * px, px - 2, px - 2);
        })
      );
      g.restore();
      // Mando
      g.save();
      g.fillStyle = "rgba(10, 4, 20, 0.85)";
      roundRect(g, 60, 292, 136, 54, 26);
      g.fill();
      neonStroke(g, "#ff2bd6", 2.5, 10);
      g.stroke();
      g.fillStyle = "#ff2bd6";
      g.fillRect(84, 314, 22, 8);
      g.fillRect(91, 307, 8, 22);
      g.fillStyle = "#ffe14d";
      g.beginPath();
      g.arc(160, 312, 6, 0, Math.PI * 2);
      g.arc(174, 326, 6, 0, Math.PI * 2);
      g.fill();
      g.restore();
      glowText(g, "ゲーム", W / 2, 54, 48, "#d9ffe8", { font: JP_FONT });
      glowText(g, "PIXEL ARCADE", W / 2, 100, 22, "#39ff88");
      glowText(g, "INSERT COIN", W / 2, 384, 18, "#ffe14d", { weight: 800 });
    },
  },

  skyTaxi: {
    color: "#ff7ae6",
    draw: (g) => {
      background(g, ["#0a0a3a", "#3a1a6a", "#ff7ae6"]);
      const rand = seeded(21);
      g.fillStyle = "#ffffff";
      for (let i = 0; i < 40; i++) g.fillRect(rand() * W, rand() * 200, 2, 2);
      radialGlow(g, 190, 120, 70, "#fff1dc", 0.5);
      g.fillStyle = "#fff1dc";
      g.beginPath();
      g.arc(190, 120, 34, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = "#3a1a6a";
      g.beginPath();
      g.arc(204, 112, 30, 0, Math.PI * 2);
      g.fill();
      skyline(g, 340, "#1a0a3a", 5);
      // Taxi volador
      g.save();
      g.translate(110, 250);
      g.rotate(-0.12);
      g.fillStyle = "#ffe14d";
      g.beginPath();
      g.moveTo(-60, 10);
      g.quadraticCurveTo(-50, -14, -20, -18);
      g.lineTo(20, -18);
      g.quadraticCurveTo(50, -14, 62, 10);
      g.lineTo(-60, 10);
      g.fill();
      g.fillStyle = "#12041f";
      g.fillRect(-58, 10, 120, 10);
      g.fillStyle = "#7df9ff";
      g.fillRect(-14, -14, 26, 10);
      neonStroke(g, "#ff2bd6", 2, 10);
      g.strokeRect(-6, -28, 14, 8);
      g.restore();
      radialGlow(g, 110, 280, 70, "#00f0ff", 0.5);
      glowText(g, "空", 56, 72, 70, "#ffe1fb", { font: JP_FONT });
      glowText(g, "SKY", 170, 196, 30, "#ffe14d");
      glowText(g, "TAXI", 170, 228, 30, "#ffe14d");
      glowText(g, "CALL 777-SKY", W / 2, 388, 16, "#ffffff", { weight: 800 });
    },
  },

  megaguay: {
    color: "#ff2bd6",
    draw: (g) => {
      background(g, ["#ff2bd6", "#6a0a5a", "#12041f"]);
      stripes(g, "#ff2bd6", 0.2);
      radialGlow(g, W / 2, 200, 110, "#ff2bd6", 0.5);
      g.save();
      neonStroke(g, "#ffe1fb", 10, 16);
      g.beginPath();
      g.arc(W / 2, 200, 58, 0, Math.PI * 2);
      g.stroke();
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        g.beginPath();
        g.moveTo(W / 2 + Math.cos(a) * 64, 200 + Math.sin(a) * 64);
        g.lineTo(W / 2 + Math.cos(a) * 86, 200 + Math.sin(a) * 86);
        g.stroke();
      }
      g.lineWidth = 6;
      g.beginPath();
      g.arc(W / 2, 200, 22, 0, Math.PI * 2);
      g.stroke();
      g.restore();
      glowText(g, "メガ", W / 2, 66, 54, "#ffe1fb", { font: JP_FONT });
      tubeText(g, "MEGAGUAY", W / 2, 324, 32, "#ff2bd6");
      glowText(g, "AUTOMATION · FASTAPI", W / 2, 364, 14, "#00f0ff", { weight: 700 });
      slashes(g, 104, 386, "#ff2bd6");
    },
  },

  dataCafe: {
    color: "#ffb347",
    draw: (g) => {
      background(g, ["#3a1a0a", "#2a0f1a", "#12041f"]);
      rain(g, "#ffcf8a", 40, 0.15);
      radialGlow(g, W / 2, 230, 110, "#ff8a3d", 0.45);
      // Vapor
      g.save();
      neonStroke(g, "rgba(255, 220, 180, 0.6)", 5, 16);
      [104, 128, 152].forEach((x, i) => {
        g.beginPath();
        g.moveTo(x, 200);
        g.bezierCurveTo(x - 18, 175 - i * 4, x + 18, 150, x, 118);
        g.stroke();
      });
      g.restore();
      // Taza con placa de circuito
      g.save();
      g.fillStyle = gradient(g, ["#fff1dc", "#c9a27a"], 0, 210, 0, 320);
      g.beginPath();
      g.moveTo(70, 212);
      g.lineTo(186, 212);
      g.lineTo(174, 312);
      g.quadraticCurveTo(128, 326, 82, 312);
      g.closePath();
      g.fill();
      neonStroke(g, "#ffb347", 3, 14);
      g.stroke();
      g.beginPath();
      g.arc(192, 256, 22, -Math.PI / 2, Math.PI / 2);
      g.stroke();
      neonStroke(g, "#00c8ff", 2, 8);
      [
        [92, 240, 120, 240, 120, 270],
        [150, 232, 150, 262, 170, 262],
        [104, 292, 140, 292],
      ].forEach((pts) => {
        g.beginPath();
        g.moveTo(pts[0], pts[1]);
        for (let k = 2; k < pts.length; k += 2) g.lineTo(pts[k], pts[k + 1]);
        g.stroke();
      });
      g.fillStyle = "#00c8ff";
      [
        [120, 270],
        [170, 262],
        [140, 292],
      ].forEach(([x, y]) => {
        g.beginPath();
        g.arc(x, y, 3.5, 0, Math.PI * 2);
        g.fill();
      });
      g.restore();
      glowText(g, "カフェ", W / 2, 58, 50, "#ffe8cc", { font: JP_FONT });
      tubeText(g, "DATA CAFÉ", W / 2, 352, 30, "#ffb347");
      glowText(g, "BYTES · BEANS · BUGS", W / 2, 386, 13, "#00c8ff", { weight: 700 });
    },
  },

  fullStack: {
    color: "#b88cff",
    draw: (g) => {
      background(g, ["#b88cff", "#3a2aff", "#0a0630"]);
      stripes(g, "#00f0ff", 0.14);
      g.save();
      neonStroke(g, "#00f0ff", 2.5, 10);
      [
        ["REACT", 160],
        ["ANGULAR", 204],
        ["NODE", 248],
      ].forEach(([label, y], i) => {
        g.fillStyle = "rgba(8, 4, 30, 0.7)";
        g.fillRect(78 + i * 8, y, W - 104 - i * 16, 32);
        g.strokeRect(78 + i * 8, y, W - 104 - i * 16, 32);
        glowText(g, label, 78 + (W - 104) / 2, y + 16, 15, "#ffe14d", { weight: 800, blur: 0.2 });
      });
      g.restore();
      verticalText(g, "フルスタック", 40, 62, 30, "#ffe1fb");
      tubeText(g, "FULL", 158, 64, 42, "#b88cff");
      tubeText(g, "STACK", 158, 110, 38, "#b88cff");
      glowText(g, "FRONTEND + BACKEND", 150, 330, 13, "#ffffff", { weight: 700 });
      glowText(g, "PYTHON · JAVA · MONGO", 150, 356, 12, "#00f0ff", { weight: 700 });
      slashes(g, 128, 382, "#b88cff");
    },
  },
};

// Diseños de las secciones del CV (se colocan cerca de su sección)
export const SECTION_DESIGNS = { megaguay: "megaguay", freelance: "fullStack" };
// El resto, en este orden, sin repetir mientras queden
export const GENERIC_DESIGNS = ["ramen", "orbital", "volt", "cyber", "future", "neonCat", "synth", "holoDrive", "arcade", "skyTaxi", "dataCafe"];

export const getBillboardColor = (design) => DESIGNS[design]?.color ?? "#ff2bd6";

const cache = new Map();

export const getBillboardTexture = (design) => {
  if (!cache.has(design)) {
    const canvas = document.createElement("canvas");
    canvas.width = W * RES;
    canvas.height = H * RES;
    const g = canvas.getContext("2d");
    g.scale(RES, RES);
    (DESIGNS[design] ?? DESIGNS.ramen).draw(g);
    frame(g, getBillboardColor(design));
    const texture = new CanvasTexture(canvas);
    texture.colorSpace = SRGBColorSpace;
    texture.anisotropy = 8;
    cache.set(design, texture);
  }
  return cache.get(design);
};
