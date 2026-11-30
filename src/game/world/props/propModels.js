import { BoxGeometry, CircleGeometry, CylinderGeometry, MeshBasicMaterial, MeshStandardMaterial, TorusGeometry } from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { getGlowTexture, getNeonMaterial } from "../materials";

// Todos los modelos miran hacia +Z (hacia la calle) con el origen en el suelo.
const part = (geo, [x, y, z], [rx, ry, rz] = [0, 0, 0]) => {
  if (rx) geo.rotateX(rx);
  if (ry) geo.rotateY(ry);
  if (rz) geo.rotateZ(rz);
  geo.translate(x, y, z);
  return geo;
};

const merge = (parts) => mergeGeometries(parts);

const METAL = new MeshStandardMaterial({ color: "#1d1533", metalness: 0.7, roughness: 0.35 });
const BENCH_WOOD = new MeshStandardMaterial({ color: "#3a2a5c", metalness: 0.3, roughness: 0.55 });
const TRASH_BODY = new MeshStandardMaterial({ color: "#12403c", metalness: 0.5, roughness: 0.4 });
const GLASS = new MeshStandardMaterial({
  color: "#0a3040",
  emissive: "#00f0ff",
  emissiveIntensity: 0.18,
  metalness: 0.2,
  roughness: 0.05,
  transparent: true,
  opacity: 0.35,
  depthWrite: false,
});
export const BULB_OFF = new MeshStandardMaterial({ color: "#222030", roughness: 0.6 });

const glowMaterials = new Map();
export const getGlowMaterial = (hex) => {
  if (!glowMaterials.has(hex)) {
    glowMaterials.set(
      hex,
      new MeshBasicMaterial({
        color: hex,
        alphaMap: getGlowTexture(),
        transparent: true,
        opacity: 0.22,
        depthWrite: false,
      })
    );
  }
  return glowMaterials.get(hex);
};
export const GLOW_GEOMETRY = new CircleGeometry(2, 24);

const GEOMETRY = {
  lamp: {
    frame: merge([
      part(new CylinderGeometry(0.18, 0.22, 0.3, 10), [0, 0.15, 0]),
      part(new CylinderGeometry(0.07, 0.09, 4.2, 8), [0, 2.25, 0]),
      part(new BoxGeometry(0.08, 0.08, 1.3), [0, 4.3, 0.6]),
      part(new BoxGeometry(0.4, 0.14, 0.55), [0, 4.22, 1.15]),
    ]),
    bulb: part(new BoxGeometry(0.3, 0.03, 0.42), [0, 4.14, 1.15]),
  },
  bench: {
    frame: merge([
      part(new BoxGeometry(0.08, 0.46, 0.46), [0.78, 0.23, 0]),
      part(new BoxGeometry(0.08, 0.46, 0.46), [-0.78, 0.23, 0]),
    ]),
    wood: merge([
      part(new BoxGeometry(1.8, 0.08, 0.5), [0, 0.46, 0]),
      part(new BoxGeometry(1.8, 0.42, 0.06), [0, 0.78, -0.24], [-0.12, 0, 0]),
    ]),
    neon: part(new BoxGeometry(1.7, 0.03, 0.03), [0, 0.41, 0.25]),
  },
  trash: {
    body: part(new CylinderGeometry(0.3, 0.26, 0.85, 14), [0, 0.43, 0]),
    lid: part(new CylinderGeometry(0.33, 0.33, 0.08, 14), [0, 0.89, 0]),
    neon: part(new TorusGeometry(0.31, 0.025, 6, 20), [0, 0.7, 0], [Math.PI / 2, 0, 0]),
  },
  busStop: {
    frame: merge([
      part(new BoxGeometry(3.4, 0.1, 1.5), [0, 2.45, 0]),
      part(new BoxGeometry(0.1, 2.4, 0.1), [1.55, 1.2, -0.6]),
      part(new BoxGeometry(0.1, 2.4, 0.1), [-1.55, 1.2, -0.6]),
      part(new BoxGeometry(0.06, 2.4, 0.06), [1.55, 1.2, 0.6]),
      part(new BoxGeometry(2.2, 0.07, 0.35), [0, 0.5, -0.35]),
      part(new BoxGeometry(0.06, 0.5, 0.3), [0.9, 0.25, -0.35]),
      part(new BoxGeometry(0.06, 0.5, 0.3), [-0.9, 0.25, -0.35]),
      part(new CylinderGeometry(0.05, 0.05, 2.6, 6), [-1.95, 1.3, 0.6]),
    ]),
    glass: merge([
      part(new BoxGeometry(3.0, 1.9, 0.04), [0, 1.25, -0.6]),
      part(new BoxGeometry(0.04, 1.9, 1.1), [1.55, 1.25, 0]),
    ]),
    neon: part(new BoxGeometry(3.42, 0.05, 0.05), [0, 2.5, 0.76]),
    ad: part(new BoxGeometry(1.1, 1.5, 0.03), [0.8, 1.25, -0.56]),
    sign: part(new BoxGeometry(0.5, 0.5, 0.06), [-1.95, 2.55, 0.6]),
  },
};

// Partes de cada modelo: `role` marca las que cambian con el choque
export const getPropMeshes = (type, tint) => {
  const g = GEOMETRY[type];
  switch (type) {
    case "lamp":
      return [
        { key: "frame", geometry: g.frame, material: METAL },
        { key: "bulb", geometry: g.bulb, material: getNeonMaterial(tint, 3), role: "bulb" },
      ];
    case "bench":
      return [
        { key: "frame", geometry: g.frame, material: METAL },
        { key: "wood", geometry: g.wood, material: BENCH_WOOD },
        { key: "neon", geometry: g.neon, material: getNeonMaterial(tint, 2.2) },
      ];
    case "trash":
      return [
        { key: "body", geometry: g.body, material: TRASH_BODY },
        { key: "lid", geometry: g.lid, material: METAL },
        { key: "neon", geometry: g.neon, material: getNeonMaterial("#39ff88", 2.2) },
      ];
    default:
      return [
        { key: "frame", geometry: g.frame, material: METAL },
        { key: "glass", geometry: g.glass, material: GLASS, role: "glass" },
        { key: "neon", geometry: g.neon, material: getNeonMaterial("#00f0ff", 2.6) },
        { key: "ad", geometry: g.ad, material: getNeonMaterial(tint, 1.3) },
        { key: "sign", geometry: g.sign, material: getNeonMaterial("#ffe14d", 2.4) },
      ];
  }
};

// Cómo reacciona cada objeto al choque
export const PROP_DEFS = {
  lamp: {
    minSpeed: 2,
    carry: 0.3,
    lift: 1.2,
    liftScale: 0.04,
    topple: 4.5, // giro para que caiga como un poste
    spin: 1.5,
    density: 1.2,
    shake: 0.25,
    collider: { half: [0.15, 2.1, 0.15], y: 2.1 },
    sensor: { half: [0.55, 1, 0.55], y: 1 },
    glow: true,
    crash: true, // a alta velocidad el coche sale despedido hacia atrás (crashAt)
  },
  bench: {
    minSpeed: 1.5,
    carry: 0.8,
    lift: 3,
    liftScale: 0.2,
    spin: 8,
    density: 0.6,
    shake: 0.15,
    collider: { half: [0.9, 0.35, 0.3], y: 0.45 },
    sensor: { half: [1.15, 0.8, 0.6], y: 0.6 },
  },
  trash: {
    minSpeed: 1,
    carry: 0.9,
    lift: 3.5,
    liftScale: 0.25,
    spin: 10,
    density: 0.4,
    shake: 0.1,
    collider: { half: [0.3, 0.45, 0.3], y: 0.45 },
    sensor: { half: [0.65, 0.8, 0.65], y: 0.6 },
    burst: { kind: "trash", y: 0.7 },
  },
  busStop: {
    minSpeed: 2.5,
    carry: 0.45,
    lift: 1.8,
    liftScale: 0.1,
    topple: 2.5,
    spin: 2,
    density: 0.25,
    shake: 0.5,
    collider: { half: [1.6, 1.25, 0.65], y: 1.25 },
    sensor: { half: [1.9, 1.3, 1.0], y: 1.3 },
    burst: { kind: "glass", y: 1.3 },
  },
};
