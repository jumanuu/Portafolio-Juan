import {
  BufferGeometry,
  CatmullRomCurve3,
  ExtrudeGeometry,
  Float32BufferAttribute,
  Shape,
  SphereGeometry,
  TubeGeometry,
  Vector3,
} from "three";
import {
  CAR_DASH,
  CAR_HEADLIGHT,
  CAR_NEON,
  CAR_NEON_INTENSITY,
  CAR_ORANGE,
  CAR_TAIL,
  getCarBodyMaterial,
  getCarGlassMaterial,
  getCarGlowTexture,
  getCarSeatMaterial,
  getCarTrimMaterial,
} from "./carMaterials";
import { getNeonMaterial } from "../world/materials";

// Coche flotante inspirado en dos referencias: casco de grafito con burbuja de
// cristal y aletas dobles (nave de montaña) + silueta baja y fluida (deportivo
// conceptual). Sin ruedas: flota sobre su luz. El coche mira hacia +Z y cabe en el
// collider de Car.jsx (1.8 x 0.7 x 3.7).

// --- Casco: secciones superelípticas a lo largo de Z ---
// [z, semiancho, base, techo]
const STATIONS = [
  [-1.9, 0.02, 0.42, 0.46],
  [-1.86, 0.5, 0.27, 0.62],
  [-1.7, 0.78, 0.21, 0.7],
  [-1.2, 0.88, 0.18, 0.69],
  [-0.4, 0.9, 0.17, 0.63],
  [0.4, 0.88, 0.17, 0.56],
  [1.1, 0.8, 0.18, 0.46],
  [1.6, 0.62, 0.2, 0.37],
  [1.86, 0.36, 0.23, 0.31],
  [1.96, 0.02, 0.26, 0.28],
];
const HULL_EXP = 2.6; // >2: sección algo cuadrada, como un casco aerodinámico
const RINGS = 40;
const SEGMENTS = 36;

// Interpolación Catmull-Rom de cada columna de STATIONS
const sampleStation = (z) => {
  const last = STATIONS.length - 1;
  let i = 0;
  while (i < last - 1 && STATIONS[i + 1][0] < z) i++;
  const p0 = STATIONS[Math.max(i - 1, 0)];
  const p1 = STATIONS[i];
  const p2 = STATIONS[i + 1];
  const p3 = STATIONS[Math.min(i + 2, last)];
  const t = Math.min(Math.max((z - p1[0]) / (p2[0] - p1[0]), 0), 1);
  const t2 = t * t;
  const t3 = t2 * t;
  const cr = (k) =>
    0.5 *
    (2 * p1[k] +
      (-p0[k] + p2[k]) * t +
      (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t2 +
      (-p0[k] + 3 * p1[k] - 3 * p2[k] + p3[k]) * t3);
  const w = Math.max(cr(1), 0.01);
  const bottom = cr(2);
  const top = Math.max(cr(3), bottom + 0.02);
  return { w, mid: (bottom + top) / 2, hh: (top - bottom) / 2 };
};

const spow = (v, e) => Math.sign(v) * Math.abs(v) ** e;

// Ancho del casco a una altura dada (para pegar las líneas neón a la superficie)
const hullX = (z, y) => {
  const { w, mid, hh } = sampleStation(z);
  const k = Math.min(Math.abs(y - mid) / hh, 0.999);
  return w * (1 - k ** HULL_EXP) ** (1 / HULL_EXP);
};

const hullGeometry = () => {
  const z0 = STATIONS[0][0];
  const z1 = STATIONS[STATIONS.length - 1][0];
  const positions = [];
  const uvs = [];
  const indices = [];
  for (let i = 0; i <= RINGS; i++) {
    const v = i / RINGS;
    const z = z0 + (z1 - z0) * v;
    const { w, mid, hh } = sampleStation(z);
    for (let j = 0; j <= SEGMENTS; j++) {
      const a = (j / SEGMENTS) * Math.PI * 2;
      positions.push(w * spow(Math.cos(a), 2 / HULL_EXP), mid + hh * spow(Math.sin(a), 2 / HULL_EXP), z);
      uvs.push(j / SEGMENTS, v);
    }
  }
  const row = SEGMENTS + 1;
  for (let i = 0; i < RINGS; i++) {
    for (let j = 0; j < SEGMENTS; j++) {
      const a = i * row + j;
      const b = a + row;
      indices.push(a, a + 1, b, a + 1, b + 1, b);
    }
  }
  const geo = new BufferGeometry();
  geo.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geo.setAttribute("uv", new Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
};

// --- Piezas auxiliares ---
const tube = (points, radius = 0.022) =>
  new TubeGeometry(new CatmullRomCurve3(points.map(([x, y, z]) => new Vector3(x, y, z))), 48, radius, 6, false);

// Línea que recorre el costado del casco a una altura relativa (0 = base, 1 = techo)
const sideLine = (side, from, to, level, out = 0.012) => {
  const pts = [];
  for (let k = 0; k <= 24; k++) {
    const z = from + ((to - from) * k) / 24;
    const { mid, hh } = sampleStation(z);
    const y = mid + hh * (level * 2 - 1);
    pts.push([side * (hullX(z, y) + out), y, z]);
  }
  return tube(pts);
};

// Labio frontal: rodea el morro de un costado al otro
const noseLip = () => {
  const pts = [];
  const y = 0.255;
  for (let k = 0; k <= 16; k++) pts.push([hullX(1.1 + k * 0.05, y) + 0.012, y, 1.1 + k * 0.05]);
  const right = pts.slice().reverse();
  const left = pts.map(([x, py, z]) => [-x, py, z]);
  return tube([...right, [0, y, 1.985], ...left], 0.024);
};

// Perfil lateral (z, y) extruido a lo ancho
const profileGeometry = (points, width, bevel = 0.02) => {
  const shape = new Shape();
  points.forEach(([z, y], i) => (i === 0 ? shape.moveTo(z, y) : shape.lineTo(z, y)));
  shape.closePath();
  const geo = new ExtrudeGeometry(shape, {
    depth: width,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 2,
  });
  geo.rotateY(-Math.PI / 2);
  geo.translate(width / 2, 0, 0);
  geo.computeVertexNormals();
  return geo;
};

// Alerón lateral plano (planta x, z) con un grosor pequeño
const wingletGeometry = (side) => {
  const pts = [
    [0.74, -1.02],
    [1.08, -1.5],
    [1.1, -1.84],
    [0.74, -1.78],
  ];
  const shape = new Shape();
  pts.forEach(([x, z], i) => (i === 0 ? shape.moveTo(side * x, z) : shape.lineTo(side * x, z)));
  shape.closePath();
  const geo = new ExtrudeGeometry(shape, { depth: 0.04, bevelEnabled: true, bevelThickness: 0.01, bevelSize: 0.01, bevelSegments: 1 });
  geo.rotateX(Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
};

const FIN = [
  [-0.95, 0.6],
  [-1.5, 1.08],
  [-1.86, 1.14],
  [-1.78, 0.6],
];

// Las geometrías se crean una sola vez: la sala de muestras usa varios coches
let shared = null;
const getGeometries = () => {
  if (shared) return shared;
  const canopy = new SphereGeometry(1, 32, 14, 0, Math.PI * 2, 0, Math.PI / 2);
  shared = {
    hull: hullGeometry(),
    canopy,
    fin: profileGeometry(FIN, 0.06),
    finEdge: tube(FIN.slice(0, 3).map(([z, y]) => [0, y + 0.02, z - 0.01]), 0.018),
    winglets: [wingletGeometry(1), wingletGeometry(-1)],
    wingletEdges: [1, -1].map((s) =>
      tube(
        [
          [s * 1.09, 0.42, -1.5],
          [s * 1.11, 0.42, -1.84],
        ],
        0.02
      )
    ),
    sideLines: [1, -1].map((s) => sideLine(s, -1.62, 1.72, 0.5)),
    lowerLines: [1, -1].map((s) => sideLine(s, -1.55, 0.55, 0.22, 0.01)),
    headlights: [1, -1].map((s) => sideLine(s, 1.5, 1.88, 0.78, 0.008)),
    lip: noseLip(),
  };
  return shared;
};

// `light={false}` omite la luz puntual (la sala de muestras usa varios coches a la vez)
const CarModel = ({ glow, ref, light = true }) => {
  const geo = getGeometries();
  const body = getCarBodyMaterial();
  const trim = getCarTrimMaterial();
  const orange = getNeonMaterial(CAR_NEON, CAR_NEON_INTENSITY);
  const glowTexture = getCarGlowTexture();

  return (
    <group ref={ref}>
      {/* Casco con textura de carbono */}
      <mesh geometry={geo.hull} material={body} />

      {/* Bajos oscuros */}
      <mesh position={[0, 0.17, -0.1]} scale={[0.78, 0.04, 1.55]} material={trim}>
        <sphereGeometry args={[1, 24, 8]} />
      </mesh>

      {/* Interior: asientos naranjas y salpicadero con luz azul */}
      {[0.24, -0.24].map((x) => (
        <group key={x} position={[x, 0, -0.3]}>
          <mesh position={[0, 0.62, 0.05]} material={getCarSeatMaterial()}>
            <boxGeometry args={[0.3, 0.07, 0.38]} />
          </mesh>
          <mesh position={[0, 0.72, -0.15]} rotation={[-0.3, 0, 0]} material={getCarSeatMaterial()}>
            <boxGeometry args={[0.28, 0.24, 0.07]} />
          </mesh>
        </group>
      ))}
      <mesh position={[0, 0.58, 0.3]} rotation={[-0.5, 0, 0]} material={trim}>
        <boxGeometry args={[0.66, 0.12, 0.05]} />
      </mesh>
      <mesh position={[0, 0.62, 0.28]} rotation={[-0.5, 0, 0]} material={getNeonMaterial(CAR_DASH, 2.4)}>
        <boxGeometry args={[0.5, 0.015, 0.02]} />
      </mesh>

      {/* Burbuja de cristal, inclinada hacia el morro */}
      <mesh
        geometry={geo.canopy}
        position={[0, 0.47, 0.12]}
        rotation={[0.08, 0, 0]}
        scale={[0.56, 0.44, 1.22]}
        material={getCarGlassMaterial()}
        renderOrder={1}
      />

      {/* Líneas neón naranjas */}
      {geo.sideLines.map((g, i) => (
        <mesh key={`side${i}`} geometry={g} material={orange} />
      ))}
      {geo.lowerLines.map((g, i) => (
        <mesh key={`low${i}`} geometry={g} material={orange} />
      ))}
      <mesh geometry={geo.lip} material={orange} />

      {/* Faros y luz trasera */}
      {geo.headlights.map((g, i) => (
        <mesh key={`head${i}`} geometry={g} material={getNeonMaterial(CAR_HEADLIGHT, 3.5)} />
      ))}
      <mesh position={[0, 0.48, -1.88]} material={getNeonMaterial(CAR_TAIL, 4)}>
        <boxGeometry args={[0.85, 0.05, 0.04]} />
      </mesh>
      {[0.3, -0.3].map((x) => (
        <mesh key={x} position={[x, 0.36, -1.86]} material={orange}>
          <boxGeometry args={[0.28, 0.035, 0.04]} />
        </mesh>
      ))}

      {/* Aletas dobles traseras con borde neón */}
      {[0.48, -0.48].map((x) => (
        <group key={x} position={[x, 0, 0]} rotation={[0, 0, x > 0 ? -0.16 : 0.16]}>
          <mesh geometry={geo.fin} material={trim} />
          <mesh geometry={geo.finEdge} material={orange} />
        </group>
      ))}

      {/* Alerones laterales */}
      {geo.winglets.map((g, i) => (
        <group key={`wing${i}`} position={[0, 0.44, 0]}>
          <mesh geometry={g} material={trim} />
        </group>
      ))}
      {geo.wingletEdges.map((g, i) => (
        <mesh key={`wingEdge${i}`} geometry={g} material={orange} />
      ))}

      {/* Luz bajo el coche (sin ruedas: flota sobre ella) */}
      <mesh ref={glow} rotation-x={-Math.PI / 2} position={[0, 0.04, 0]}>
        <planeGeometry args={[3.8, 5.8]} />
        <meshBasicMaterial
          color={CAR_ORANGE}
          alphaMap={glowTexture}
          transparent
          opacity={0.55}
          depthWrite={false}
          toneMapped={false}
        />
      </mesh>
      {light && <pointLight position={[0, 0.9, 0]} color={CAR_ORANGE} intensity={14} distance={8} decay={2} />}
    </group>
  );
};

export default CarModel;
