import {
  BoxGeometry,
  BufferGeometry,
  CylinderGeometry,
  EdgesGeometry,
  Float32BufferAttribute,
  IcosahedronGeometry,
  LatheGeometry,
  Matrix4,
  Quaternion,
  SphereGeometry,
  TorusGeometry,
  Vector2,
  Vector3,
} from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

// Formas de edificio construidas como piezas físicas. Cada forma devuelve:
//   parts: [{ geometry, position, quaternion, material, role, collider, group, density, extras, level }]
//   intact (opcional): geometría para el edificio entero cuando las piezas no sirven (bloque de cubos)
//   uniform (opcional): todas las piezas comparten geometría → se dibujan con InstancedRigidBodies
// El origen del edificio está en el centro de su base (y = 0).
//
// Roles: definen cómo sale volando cada pieza (ver breaks/physicsBreaks.js)
//   floor, slab, stalk → escombro normal · wedge → se abre como pétalo · ring → gira como disco
//   disc → cae dando vueltas como moneda · shard → vidrio que se dispersa · core → sale rebotando

const TILE_X = 4; // ancho de un bloque de 4x4 ventanas, en unidades del mundo
const TILE_Y = 4.5;
const DARK_UV = 0.02; // punto negro de la textura: techos y caras interiores sin ventanas
const UP = new Vector3(0, 1, 0);
const ONE = new Vector3(1, 1, 1);
const IDENTITY = [0, 0, 0, 1];

export const DEFAULT_BREAKS = {
  block: "shatter",
  stepped: "topple",
  ringed: "shatter",
  dome: "shatter",
  crystals: "shatter",
  twisted: "collapse",
  saucer: "shatter",
};

export const seededRandom = (seed) => {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const toArr = (q) => [q.x, q.y, q.z, q.w];
const yawQ = (a) => toArr(new Quaternion().setFromAxisAngle(UP, a));

// ---------------------------------------------------------------------------
// Geometrías con UV de ventanas a escala real (v continua entre pisos: y0)
// ---------------------------------------------------------------------------

const boxGeo = (w, h, d, y0 = 0, windows = true) => {
  const g = new BoxGeometry(w, h, d);
  const uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) {
    const face = Math.floor(i / 4); // +x, -x, +y, -y, +z, -z
    if (!windows || face === 2 || face === 3) {
      uv.setXY(i, DARK_UV, DARK_UV);
      continue;
    }
    const span = face < 2 ? d : w;
    uv.setXY(i, uv.getX(i) * Math.max(1, Math.round(span / TILE_X)), (y0 + uv.getY(i) * h) / TILE_Y);
  }
  return g;
};

const cylGeo = (rt, rb, h, seg, y0 = 0) => {
  const g = new CylinderGeometry(rt, rb, h, seg, 1);
  const uv = g.attributes.uv;
  const torso = (seg + 1) * 2;
  const repeat = Math.max(1, Math.round((Math.PI * 2 * Math.max(rt, rb)) / TILE_X));
  for (let i = 0; i < uv.count; i++) {
    if (i >= torso) uv.setXY(i, DARK_UV, DARK_UV);
    else uv.setXY(i, uv.getX(i) * repeat, (y0 + uv.getY(i) * h) / TILE_Y);
  }
  return g;
};

const makeGeometry = (pos, uv) => {
  const g = new BufferGeometry();
  g.setAttribute("position", new Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  return g;
};

// Gajo de cilindro cerrado (pared curva con ventanas, caras planas oscuras),
// centrado en su centroide para que la física lo lance hacia fuera.
const wedgeGeo = (r, h, a0, da, seg, y0) => {
  const pos = [];
  const uv = [];
  const hh = h / 2;
  const dark = [DARK_UV, DARK_UV];
  const P = (a, y) => [r * Math.sin(a), y, r * Math.cos(a)];
  const wallUV = (a, y) => [(r * a) / TILE_X, (y0 + y + hh) / TILE_Y];
  const tri = (a, b, c, ua = dark, ub = dark, uc = dark) => {
    pos.push(...a, ...b, ...c);
    uv.push(...ua, ...ub, ...uc);
  };
  const top = [0, hh, 0];
  const bottom = [0, -hh, 0];
  for (let k = 0; k < seg; k++) {
    const a1 = a0 + (da * k) / seg;
    const a2 = a0 + (da * (k + 1)) / seg;
    const A = P(a1, -hh);
    const B = P(a2, -hh);
    const C = P(a2, hh);
    const D = P(a1, hh);
    tri(A, B, C, wallUV(a1, -hh), wallUV(a2, -hh), wallUV(a2, hh));
    tri(A, C, D, wallUV(a1, -hh), wallUV(a2, hh), wallUV(a1, hh));
    tri(top, D, C);
    tri(bottom, B, A);
  }
  const R0b = P(a0, -hh);
  const R0t = P(a0, hh);
  const R1b = P(a0 + da, -hh);
  const R1t = P(a0 + da, hh);
  tri(bottom, R0b, R0t);
  tri(bottom, R0t, top);
  tri(bottom, R1t, R1b);
  tri(bottom, top, R1t);

  const g = makeGeometry(pos, uv);
  const mid = a0 + da / 2;
  const cx = r * 0.6 * Math.sin(mid);
  const cz = r * 0.6 * Math.cos(mid);
  g.translate(-cx, 0, -cz);
  return { geometry: g, cx, cz };
};

// Panel de vidrio: prisma fino a partir de un triángulo exterior y otro interior
const shardGeo = (outer, inner) => {
  const [a, b, c] = outer;
  const [a2, b2, c2] = inner;
  const faces = [
    [a, b, c],
    [a2, c2, b2],
    [a, a2, b2],
    [a, b2, b],
    [b, b2, c2],
    [b, c2, c],
    [c, c2, a2],
    [c, a2, a],
  ];
  const pos = [];
  faces.forEach((f) => f.forEach((v) => pos.push(v.x, v.y, v.z)));
  return makeGeometry(pos, new Array((pos.length / 3) * 2).fill(DARK_UV));
};

const hullOf = (geometry) => ({ type: "hull", args: [geometry.attributes.position.array] });

const part = (geometry, position, opts = {}) => ({
  geometry,
  position,
  quaternion: opts.quaternion ?? IDENTITY,
  material: opts.material ?? "body",
  role: opts.role ?? "floor",
  collider: opts.collider ?? hullOf(geometry),
  group: opts.group ?? "debris",
  density: opts.density ?? 0.15,
  extras: opts.extras ?? [],
  level: 0,
});

// ---------------------------------------------------------------------------
// Formas
// ---------------------------------------------------------------------------

// 1. Bloque: la caja de siempre, rota en cubos pequeños
const block = ({ w, h, d }) => {
  const side = Math.max(1.1, Math.cbrt((w * h * d) / 48));
  const nx = Math.max(2, Math.round(w / side));
  const nz = Math.max(2, Math.round(d / side));
  const ny = Math.max(2, Math.min(Math.round(h / side), Math.floor(80 / (nx * nz))));
  const size = [w / nx, h / ny, d / nz];
  const geometry = new BoxGeometry(size[0] * 0.96, size[1] * 0.96, size[2] * 0.96);
  const collider = { type: "cuboid", args: size.map((s) => s * 0.48) };
  const parts = [];
  for (let i = 0; i < nx; i++) {
    for (let j = 0; j < ny; j++) {
      for (let k = 0; k < nz; k++) {
        parts.push(
          part(geometry, [-w / 2 + size[0] * (i + 0.5), size[1] * (j + 0.5), -d / 2 + size[2] * (k + 0.5)], {
            material: "chunk",
            collider,
          })
        );
      }
    }
  }
  const body = boxGeo(w, h, d, 0);
  body.translate(0, h / 2, 0);
  return { parts, uniform: true, intact: [{ geometry: body, material: "body" }] };
};

// 2. Rascacielos escalonado: cuerpos que se estrechan, franja neón en cada escalón
const stepped = ({ w, h, d }, rand) => {
  const tiers = h < 10 ? 2 : h < 18 ? 3 : 4;
  const fractions = { 2: [0.62, 0.38], 3: [0.48, 0.32, 0.2], 4: [0.4, 0.27, 0.2, 0.13] }[tiers];
  const widths = [1, 0.76, 0.56, 0.42];
  const parts = [];
  let y = 0;
  let last = { ox: 0, oz: 0, tw: w, td: d };
  fractions.forEach((f, ti) => {
    const th = h * f;
    const tw = w * widths[ti];
    const td = d * widths[ti];
    const ox = ti === 0 ? 0 : (w - tw) * 0.5 * (rand() - 0.5);
    const oz = ti === 0 ? 0 : (d - td) * 0.5 * (rand() - 0.5);
    const floors = Math.max(1, Math.round(th / 3.2));
    const fh = th / floors;
    const pieces = tw > 5.5 ? [[-tw / 4, tw / 2], [tw / 4, tw / 2]] : [[0, tw]];
    for (let fi = 0; fi < floors; fi++) {
      const y0 = y + fi * fh;
      const ledge = fi === floors - 1 && ti < tiers - 1;
      pieces.forEach(([px, pw]) => {
        const geometry = boxGeo(pw - 0.02, fh - 0.03, td, y0);
        const extras = ledge
          ? [
              {
                geometry: new BoxGeometry(pw + 0.06, 0.1, td + 0.14).translate(0, (fh - 0.03) / 2 + 0.03, 0),
                material: "neon",
              },
            ]
          : [];
        parts.push(
          part(geometry, [ox + px, y0 + fh / 2, oz], {
            collider: { type: "cuboid", args: [(pw - 0.02) / 2, (fh - 0.03) / 2, td / 2] },
            extras,
          })
        );
      });
    }
    y += th;
    last = { ox, oz, tw, td };
  });
  const ant = clamp(h * 0.18, 1.5, 4.5);
  const tip = new SphereGeometry(0.2, 8, 6).translate(0, ant / 2 + 0.1, 0);
  parts.push(
    part(new CylinderGeometry(0.07, 0.12, ant, 6), [last.ox + last.tw * 0.2, h + ant / 2, last.oz - last.td * 0.2], {
      material: "dark",
      role: "stalk",
      collider: { type: "cylinder", args: [ant / 2, 0.15] },
      extras: [{ geometry: tip, material: "tip" }],
    })
  );
  return { parts };
};

// 3. Torre de anillos: cilindro en gajos con anillos neón flotando
const ringed = ({ w, h, d }) => {
  const R = (Math.min(w, d) / 2) * 0.86;
  const segs = h < 10 ? 1 : h < 18 ? 2 : 3;
  const capH = Math.max(0.8, h * 0.1);
  const bodyH = h - capH;
  const segH = bodyH / segs;
  const WEDGES = 6;
  const parts = [];
  for (let s = 0; s < segs; s++) {
    for (let k = 0; k < WEDGES; k++) {
      const { geometry, cx, cz } = wedgeGeo(R, segH - 0.04, (k * Math.PI * 2) / WEDGES, (Math.PI * 2) / WEDGES, 4, s * segH);
      parts.push(part(geometry, [cx, s * segH + segH / 2, cz], { role: "wedge" }));
    }
  }
  const spireLen = capH * 1.6 + 1;
  const spire = new CylinderGeometry(0.05, 0.09, spireLen, 6).translate(0, capH / 2 + spireLen / 2, 0);
  parts.push(
    part(new CylinderGeometry(R * 0.18, R * 0.92, capH, 18), [0, bodyH + capH / 2, 0], {
      material: "dark",
      collider: { type: "cylinder", args: [capH / 2, R * 0.9] },
      extras: [{ geometry: spire, material: "neon" }],
    })
  );
  for (let s = 0; s < segs; s++) {
    const ring = new TorusGeometry(R + 0.85, 0.13, 8, 40);
    ring.rotateX(Math.PI / 2);
    parts.push(
      part(ring, [0, (bodyH * (s + 0.6)) / segs, 0], {
        material: "neon",
        role: "ring",
        group: "piece",
        density: 0.1,
        collider: { type: "cylinder", args: [0.15, R + 0.95] },
      })
    );
  }
  return { parts };
};

// 4. Cúpula alienígena: base cilíndrica, cúpula de paneles de vidrio y núcleo brillante
const dome = ({ w, h, d }) => {
  const R = (Math.min(w, d) / 2) * 0.92;
  const hb = clamp(h * 0.28, 1.4, 6);
  const sy = Math.max(0.8, (h - hb) / R); // las cúpulas altas se vuelven cápsulas
  const parts = [];
  for (let k = 0; k < 4; k++) {
    const { geometry, cx, cz } = wedgeGeo(R, hb - 0.03, (k * Math.PI) / 2, Math.PI / 2, 5, 0);
    parts.push(part(geometry, [cx, hb / 2, cz], { role: "wedge" }));
  }

  const ico = new IcosahedronGeometry(1, 1);
  const p = ico.attributes.position;
  const toDome = (i) => new Vector3(p.getX(i) * R * 0.97, hb + Math.max(p.getY(i), 0) * R * sy, p.getZ(i) * R * 0.97);
  for (let i = 0; i < p.count; i += 3) {
    const cy = (p.getY(i) + p.getY(i + 1) + p.getY(i + 2)) / 3;
    if (cy < -0.02) continue;
    const verts = [toDome(i), toDome(i + 1), toDome(i + 2)];
    if (Math.max(...verts.map((v) => v.y)) - hb < 0.05) continue;
    const center = verts[0].clone().add(verts[1]).add(verts[2]).divideScalar(3);
    const inner = verts.map((v) => {
      const toward = new Vector3(0, clamp(v.y, hb, hb + R * sy * 0.7), 0).sub(v).normalize();
      return v.clone().addScaledVector(toward, 0.12).sub(center);
    });
    const geometry = shardGeo(
      verts.map((v) => v.clone().sub(center)),
      inner
    );
    parts.push(part(geometry, center.toArray(), { material: "glass", role: "shard", density: 0.1 }));
  }
  ico.dispose();

  const ring = new TorusGeometry(R * 1.01, 0.1, 6, 40);
  ring.rotateX(Math.PI / 2);
  parts.push(
    part(ring, [0, hb, 0], {
      material: "neon",
      role: "ring",
      group: "piece",
      density: 0.1,
      collider: { type: "cylinder", args: [0.12, R * 1.05] },
    })
  );
  const coreR = R * 0.36;
  parts.push(
    part(new SphereGeometry(coreR, 16, 12), [0, hb + R * sy * 0.42, 0], {
      material: "core",
      role: "core",
      group: "piece",
      density: 0.2,
      collider: { type: "ball", args: [coreR] },
    })
  );
  return { parts };
};

// 5. Agujas de cristal: racimo de prismas hexagonales con punta
const crystals = ({ w, h, d }, rand) => {
  const m = Math.min(w, d);
  const plinthH = 0.5;
  const parts = [
    part(boxGeo(w * 0.92, plinthH, d * 0.92, 0, false), [0, plinthH / 2, 0], {
      material: "dark",
      collider: { type: "cuboid", args: [w * 0.46, plinthH / 2, d * 0.46] },
    }),
  ];
  const count = h < 10 ? 3 : h < 18 ? 4 : 5;
  const spires = [{ x: 0, z: 0, r: m * 0.19, len: h - plinthH, tilt: 0, angle: 0 }];
  for (let i = 1; i < count; i++) {
    const angle = (i / (count - 1)) * Math.PI * 2 + rand() * 0.6;
    const dist = m * 0.27;
    spires.push({
      x: Math.sin(angle) * dist,
      z: Math.cos(angle) * dist,
      r: m * 0.19 * (0.5 + rand() * 0.25),
      len: (h - plinthH) * (0.35 + rand() * 0.35),
      tilt: 0.12 + rand() * 0.12,
      angle,
    });
  }
  spires.forEach((sp) => {
    const tiltQ = new Quaternion().setFromAxisAngle(new Vector3(Math.cos(sp.angle), 0, -Math.sin(sp.angle)), sp.tilt);
    const q = toArr(tiltQ.clone().multiply(new Quaternion().setFromAxisAngle(UP, rand() * Math.PI)));
    const dir = UP.clone().applyQuaternion(tiltQ);
    const base = new Vector3(sp.x, plinthH, sp.z);
    const tipH = sp.r * 2.4;
    const segCount = sp.len < 6 ? 1 : sp.len < 13 ? 2 : 3;
    const segLen = Math.max(0.5, (sp.len - tipH) / segCount);
    let rTop = sp.r;
    for (let k = 0; k < segCount; k++) {
      const rb = sp.r * (1 - 0.07 * k);
      rTop = sp.r * (1 - 0.07 * (k + 1));
      const center = base.clone().addScaledVector(dir, segLen * (k + 0.5));
      parts.push(
        part(new CylinderGeometry(rTop, rb, segLen * 0.98, 6), center.toArray(), {
          quaternion: q,
          material: "crystal",
          role: "shard",
          density: 0.12,
        })
      );
    }
    const tipCenter = base.clone().addScaledVector(dir, segLen * segCount + tipH / 2);
    parts.push(
      part(new CylinderGeometry(0, rTop, tipH, 6), tipCenter.toArray(), {
        quaternion: q,
        material: "crystal",
        role: "shard",
        density: 0.12,
      })
    );
  });
  return { parts };
};

// 6. Torre retorcida: placas apiladas, cada una girada respecto a la anterior
const twisted = ({ w, h, d }, rand) => {
  const n = clamp(Math.round(h / 1.25), 4, 20);
  const sh = h / n;
  const slabH = sh * 0.88;
  const s = Math.min(w, d) * 0.72;
  const total = 1.2 + rand() * 0.5;
  const parts = [];
  for (let i = 0; i < n; i++) {
    const extras =
      i < n - 1
        ? [
            {
              geometry: new BoxGeometry(s * 1.05, 0.07, s * 1.05).translate(0, slabH / 2 + (sh - slabH) / 2, 0),
              material: "neon",
            },
          ]
        : [];
    parts.push(
      part(boxGeo(s, slabH, s, i * sh), [0, i * sh + slabH / 2, 0], {
        quaternion: yawQ((i / n) * total),
        role: "slab",
        collider: { type: "cuboid", args: [s / 2, slabH / 2, s / 2] },
        extras,
      })
    );
  }
  return { parts, breakParams: { sweep: 0.6 } };
};

// 7. Platillo: tallo segmentado con un platillo volador encima
const saucer = ({ w, h, d }) => {
  const m = Math.min(w, d);
  const rs = Math.max(0.45, m * 0.14);
  const baseH = 0.9;
  const t = clamp(h * 0.09, 0.8, 1.8);
  const Rd = clamp(Math.max(w, d) * 0.62, 2.8, 7);
  const stalkTop = h - t;
  const segs = h < 10 ? 2 : h < 18 ? 3 : 4;
  const segH = (stalkTop - baseH) / segs;
  const parts = [
    part(new CylinderGeometry(rs * 1.3, rs * 2.3, baseH, 16), [0, baseH / 2, 0], {
      material: "dark",
      collider: { type: "cylinder", args: [baseH / 2, rs * 2.2] },
    }),
  ];
  for (let k = 0; k < segs; k++) {
    const y0 = baseH + k * segH;
    parts.push(
      part(cylGeo(rs, rs * 1.06, segH - 0.03, 14, y0), [0, y0 + segH / 2, 0], {
        role: "stalk",
        collider: { type: "cylinder", args: [(segH - 0.03) / 2, rs * 1.05] },
      })
    );
  }
  const profile = [
    [0.001, -t * 0.5],
    [Rd * 0.55, -t * 0.42],
    [Rd, -t * 0.04],
    [Rd * 0.97, t * 0.06],
    [Rd * 0.5, t * 0.34],
    [0.001, t * 0.42],
  ].map(([x, y]) => new Vector2(x, y));
  const rim = new TorusGeometry(Rd * 0.99, 0.07, 6, 48);
  rim.rotateX(Math.PI / 2);
  const lights = mergeGeometries(
    Array.from({ length: 6 }, (_, i) => {
      const a = (i / 6) * Math.PI * 2;
      return new SphereGeometry(0.16, 8, 6).translate(Math.sin(a) * Rd * 0.62, -t * 0.4, Math.cos(a) * Rd * 0.62);
    })
  );
  parts.push(
    part(new LatheGeometry(profile, 28), [0, stalkTop + t * 0.5, 0], {
      material: "metal",
      role: "disc",
      density: 0.1,
      collider: { type: "cylinder", args: [t * 0.42, Rd] },
      extras: [
        { geometry: rim, material: "neon" },
        { geometry: lights, material: "neonAlt" },
      ],
    })
  );
  parts.push(
    part(new SphereGeometry(Rd * 0.3, 18, 8, 0, Math.PI * 2, 0, Math.PI / 2), [0, stalkTop + t * 0.86, 0], {
      material: "glass",
      role: "core",
      group: "piece",
      density: 0.1,
      collider: { type: "ball", args: [Rd * 0.25] },
    })
  );
  return { parts };
};

const BUILDERS = { block, stepped, ringed, dome, crystals, twisted, saucer };

export const buildArchetype = (type, spec) => {
  const builder = BUILDERS[type] ?? block;
  const model = builder(spec, seededRandom(spec.seed ?? 1));
  model.parts.forEach((p) => {
    p.level = clamp(p.position[1] / spec.h, 0, 1);
  });
  model.defaultBreak = DEFAULT_BREAKS[type] ?? "shatter";
  model.breakParams = model.breakParams ?? {};
  return model;
};

export const disposeArchetype = (model) => {
  const seen = new Set();
  const dispose = (g) => {
    if (seen.has(g)) return;
    seen.add(g);
    g.dispose();
  };
  model.parts.forEach((p) => {
    dispose(p.geometry);
    p.extras.forEach((e) => dispose(e.geometry));
  });
  model.intact?.forEach((i) => dispose(i.geometry));
};

// ---------------------------------------------------------------------------
// Edificio intacto: piezas fusionadas por material (pocas draw calls) + bordes neón
// ---------------------------------------------------------------------------

const EDGE_MATERIALS = new Set(["body", "dark", "metal", "glass", "crystal"]);

const prepare = (geometry, matrix) => {
  const g = geometry.index ? geometry.toNonIndexed() : geometry.clone();
  Object.keys(g.attributes).forEach((name) => {
    if (name !== "position" && name !== "normal" && name !== "uv") g.deleteAttribute(name);
  });
  if (!g.attributes.uv) g.setAttribute("uv", new Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
  if (!g.attributes.normal) g.computeVertexNormals();
  if (matrix) g.applyMatrix4(matrix);
  return g;
};

export const buildIntact = (model) => {
  const buckets = {};
  const add = (geometry, key, matrix) => (buckets[key] ??= []).push(prepare(geometry, matrix));

  if (model.intact) {
    model.intact.forEach((i) => add(i.geometry, i.material));
  } else {
    model.parts.forEach((p) => {
      const matrix = new Matrix4().compose(new Vector3(...p.position), new Quaternion(...p.quaternion), ONE);
      add(p.geometry, p.material, matrix);
      p.extras.forEach((e) => add(e.geometry, e.material, matrix));
    });
  }

  const meshes = Object.entries(buckets).map(([key, list]) => {
    const geometry = mergeGeometries(list);
    list.forEach((g) => g.dispose());
    return { key, geometry };
  });
  const edgeList = meshes.filter((m) => EDGE_MATERIALS.has(m.key)).map((m) => new EdgesGeometry(m.geometry, 30));
  const edges = edgeList.length ? mergeGeometries(edgeList) : null;
  edgeList.forEach((g) => g.dispose());
  return { meshes, edges };
};
