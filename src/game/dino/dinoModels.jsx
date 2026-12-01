import {
  BoxGeometry,
  BufferAttribute,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DoubleSide,
  Euler,
  Matrix4,
  MeshStandardMaterial,
  OctahedronGeometry,
  Quaternion,
  SphereGeometry,
  Vector3,
} from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { getNeonMaterial } from "../world/materials";

// Modelos low-poly de los dinosaurios, hechos con primitivas. Las piezas fijas
// de cada parte se fusionan en una sola geometría con colores por vértice (un
// solo material para todos); solo las articulaciones van en grupos aparte, con
// refs (props *Ref) para animarlas. Coordenadas locales: +z hacia delante, suelo en y = 0.

const PRIMS = {
  sphere: new SphereGeometry(1, 10, 8),
  box: new BoxGeometry(1, 1, 1),
  cone: new ConeGeometry(1, 1, 8),
  cyl: new CylinderGeometry(1, 1, 1, 8),
  oct: new OctahedronGeometry(1),
};
const HALF_PI = Math.PI / 2;

const matrix = new Matrix4();
const quat = new Quaternion();
// Pieza: primitiva movida, girada, escalada y pintada de un color
const piece = (kind, color, p = [0, 0, 0], s = [1, 1, 1], r = [0, 0, 0]) => {
  const g = PRIMS[kind].clone();
  quat.setFromEuler(new Euler(r[0], r[1], r[2]));
  g.applyMatrix4(matrix.compose(new Vector3(...p), quat, new Vector3(...s)));
  const c = new Color(color);
  const n = g.attributes.position.count;
  const colors = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    colors[i * 3] = c.r;
    colors[i * 3 + 1] = c.g;
    colors[i * 3 + 2] = c.b;
  }
  g.setAttribute("color", new BufferAttribute(colors, 3));
  return g;
};
const merge = (pieces) => mergeGeometries(pieces.flat(2));
// Cono que apunta hacia +z (adelante) o -z (atrás)
const FWD = [HALF_PI, 0, 0];
const BACK = [-HALF_PI, 0, 0];
const mirror = (fn) => [fn(1), fn(-1)];

const DINO_MATERIAL = new MeshStandardMaterial({
  vertexColors: true,
  roughness: 0.85,
  metalness: 0,
  flatShading: true,
});
const WING_MATERIAL = new MeshStandardMaterial({
  vertexColors: true,
  roughness: 0.8,
  flatShading: true,
  side: DoubleSide,
});

// Proyectan la sombra dinámica del sol (solo se dibuja cerca del coche)
const Part = ({ geometry, material = DINO_MATERIAL }) => <mesh castShadow geometry={geometry} material={material} />;

// --- T-Rex: unas 2,5 veces el largo del coche
const TREX_C = { skin: "#4f6b3a", dark: "#33482a", belly: "#b9a36d", eye: "#ffcc33", tooth: "#f2ead2", mouth: "#7a1f1f" };
const TREX_HIP = 3;
const TREX = {
  body: merge([
    piece("sphere", TREX_C.skin, [0, 3.2, 0], [1.3, 1.4, 2.4], [-0.12, 0, 0]),
    piece("sphere", TREX_C.belly, [0, 2.85, 0.25], [1.05, 1.05, 2.0], [-0.12, 0, 0]),
    piece("sphere", TREX_C.skin, [0, 3.95, 1.85], [0.8, 0.9, 1.05], [-0.5, 0, 0]),
    [-0.8, 0.1, 0.9].map((z) => piece("box", TREX_C.dark, [0, 4.45, z], [1.5, 0.12, 0.35], [-0.12, 0, 0])),
  ]),
  head: merge([
    piece("box", TREX_C.skin, [0, 0.25, 0.9], [1.0, 0.9, 1.9]),
    piece("box", TREX_C.skin, [0, 0.12, 1.85], [0.82, 0.55, 1.0]),
    piece("box", TREX_C.dark, [0, 0.72, 0.75], [0.9, 0.12, 0.7]),
    mirror((m) => piece("box", TREX_C.dark, [m * 0.42, 0.68, 0.95], [0.22, 0.2, 0.4])),
    mirror((m) => piece("sphere", TREX_C.eye, [m * 0.5, 0.48, 0.95], [0.1, 0.12, 0.12])),
    mirror((m) => piece("sphere", "#111111", [m * 0.56, 0.48, 1.0], [0.05, 0.08, 0.06])),
    // Dientes de arriba
    [0.9, 1.25, 1.6, 1.95, 2.25].flatMap((z) =>
      mirror((m) => piece("cone", TREX_C.tooth, [m * 0.36, -0.22, z], [0.06, 0.22, 0.06], [Math.PI, 0, 0]))
    ),
  ]),
  jaw: merge([
    piece("box", TREX_C.skin, [0, -0.12, 0.95], [0.78, 0.3, 1.9]),
    piece("box", TREX_C.mouth, [0, 0.04, 0.95], [0.62, 0.06, 1.7]),
    piece("box", TREX_C.belly, [0, -0.25, 0.8], [0.7, 0.1, 1.5]),
    [0.6, 1.0, 1.4, 1.8].flatMap((z) => mirror((m) => piece("cone", TREX_C.tooth, [m * 0.32, 0.12, z], [0.05, 0.18, 0.05]))),
  ]),
  // Pata en tres tramos: muslo (desde la cadera), espinilla (desde la rodilla) y pie (desde el tobillo)
  thigh: merge([piece("sphere", TREX_C.skin, [0, -0.55, 0.05], [0.62, 1.05, 0.85])]),
  shin: merge([
    piece("cyl", TREX_C.skin, [0, -0.68, -0.2], [0.27, 1.5, 0.27], [0.3, 0, 0]),
    piece("sphere", TREX_C.dark, [0, 0, 0], [0.32, 0.32, 0.32]),
  ]),
  foot: merge([
    piece("box", TREX_C.dark, [0, -0.2, 0.42], [0.6, 0.24, 1.1]),
    [-0.18, 0, 0.18].map((x) => piece("cone", TREX_C.tooth, [x, -0.22, 1.07], [0.06, 0.25, 0.06], FWD)),
  ]),
  arm: merge([
    piece("cyl", TREX_C.skin, [0, -0.3, 0.12], [0.14, 0.7, 0.14], [0.9, 0, 0]),
    piece("cone", TREX_C.tooth, [0, -0.5, 0.42], [0.06, 0.18, 0.06], [2.4, 0, 0]),
  ]),
  tail1: merge([piece("cone", TREX_C.skin, [0, 0, -1.5], [0.9, 3.2, 0.95], BACK), piece("box", TREX_C.dark, [0, 0.6, -0.8], [0.5, 0.1, 1.2])]),
  tail2: merge([piece("cone", TREX_C.skin, [0, 0, -1.3], [0.48, 2.7, 0.5], BACK)]),
};

const TRexLeg = ({ side, hipRef, kneeRef, footRef }) => (
  <group ref={hipRef} position={[side * 0.8, TREX_HIP, -0.2]}>
    <Part geometry={TREX.thigh} />
    <group ref={kneeRef} position={[0, -1.2, 0.2]}>
      <Part geometry={TREX.shin} />
      <group ref={footRef} position={[0, -1.4, -0.42]}>
        <Part geometry={TREX.foot} />
      </group>
    </group>
  </group>
);

export const TRexModel = ({
  bodyRef,
  headRef,
  jawRef,
  tail1Ref,
  tail2Ref,
  legLRef,
  legRRef,
  kneeLRef,
  kneeRRef,
  footLRef,
  footRRef,
  armLRef,
  armRRef,
}) => (
  <group scale={0.85}>
    <group ref={bodyRef}>
      <Part geometry={TREX.body} />
      <group ref={armLRef} position={[0.75, 3.3, 1.85]} rotation={[0, 0, 0.3]}>
        <Part geometry={TREX.arm} />
      </group>
      <group ref={armRRef} position={[-0.75, 3.3, 1.85]} rotation={[0, 0, -0.3]}>
        <Part geometry={TREX.arm} />
      </group>
      <group ref={headRef} position={[0, 4.2, 2.4]}>
        <Part geometry={TREX.head} />
        <group ref={jawRef} position={[0, -0.18, 0.2]}>
          <Part geometry={TREX.jaw} />
        </group>
      </group>
      <group ref={tail1Ref} position={[0, 3.3, -2.0]} rotation={[0.08, 0, 0]}>
        <Part geometry={TREX.tail1} />
        <group ref={tail2Ref} position={[0, -0.05, -2.9]}>
          <Part geometry={TREX.tail2} />
        </group>
      </group>
    </group>
    <TRexLeg side={1} hipRef={legLRef} kneeRef={kneeLRef} footRef={footLRef} />
    <TRexLeg side={-1} hipRef={legRRef} kneeRef={kneeRRef} footRef={footRRef} />
  </group>
);
// Distancia de la boca al centro del T-Rex (ya escalado: (2,4 + 2,1) × 0,85)
export const TREX_MOUTH = 3.8;

// --- Triceratops
const TRIKE_C = { skin: "#b5652e", belly: "#e0b17a", frill: "#d9843a", spot: "#6d2f16", edge: "#f2d39b", horn: "#efe6cf" };
const TRIKE = {
  body: merge([
    piece("sphere", TRIKE_C.skin, [0, 1.75, -0.1], [1.3, 1.15, 2.2]),
    piece("sphere", TRIKE_C.belly, [0, 1.35, 0.1], [1.05, 0.8, 1.8]),
    [-1, 0, 1].map((k) => piece("sphere", TRIKE_C.spot, [k * 0.5, 2.7, -0.3 + k * 0.4], [0.3, 0.12, 0.35])),
    piece("cone", TRIKE_C.skin, [0, 1.6, -2.9], [0.6, 2.0, 0.6], [-HALF_PI + 0.15, 0, 0]),
  ]),
  head: merge([
    piece("sphere", TRIKE_C.skin, [0, 0, 0.6], [0.75, 0.7, 0.95]),
    piece("cone", TRIKE_C.horn, [0, -0.2, 1.5], [0.33, 0.6, 0.33], FWD),
    // Gola: disco inclinado hacia atrás, con borde y manchas
    piece("cyl", TRIKE_C.frill, [0, 0.6, 0.1], [1.35, 0.12, 1.25], [HALF_PI - 0.45, 0, 0]),
    piece("cyl", TRIKE_C.edge, [0, 0.62, 0.06], [1.45, 0.08, 1.35], [HALF_PI - 0.45, 0, 0]),
    [-0.6, 0, 0.6].map((x) => piece("sphere", TRIKE_C.spot, [x, 0.75 + Math.abs(x) * -0.3, 0.2], [0.18, 0.18, 0.06], [-0.45, 0, 0])),
    Array.from({ length: 7 }, (_, i) => {
      const a = (i / 6) * Math.PI;
      return piece("cone", TRIKE_C.edge, [Math.cos(a) * 1.4, 0.65 + Math.sin(a) * 1.25 * 0.9, -0.35 - Math.sin(a) * 0.45], [0.13, 0.35, 0.13], [-0.45, 0, -Math.cos(a) * 1.2 + 0]);
    }),
    // Cuernos de la frente y de la nariz
    mirror((m) => piece("cone", TRIKE_C.horn, [m * 0.36, 0.62, 1.15], [0.13, 1.4, 0.13], [HALF_PI - 0.4, 0, 0])),
    piece("cone", TRIKE_C.horn, [0, 0.3, 1.35], [0.1, 0.4, 0.1], [0.5, 0, 0]),
    mirror((m) => piece("sphere", "#111111", [m * 0.48, 0.22, 0.95], [0.08, 0.09, 0.09])),
  ]),
  leg: merge([piece("cyl", TRIKE_C.skin, [0, -0.7, 0], [0.32, 1.4, 0.32]), piece("sphere", TRIKE_C.spot, [0, -1.38, 0.06], [0.36, 0.16, 0.42])]),
};

export const TrikeModel = ({ headRef, legFLRef, legFRRef, legBLRef, legBRRef, starsRef }) => (
  <group>
    <Part geometry={TRIKE.body} />
    <group ref={headRef} position={[0, 1.75, 1.9]}>
      <Part geometry={TRIKE.head} />
    </group>
    {[
      [0.75, 1.0, legFLRef],
      [-0.75, 1.0, legFRRef],
      [0.8, -1.2, legBLRef],
      [-0.8, -1.2, legBRRef],
    ].map(([x, z, legRef], i) => (
      <group key={i} ref={legRef} position={[x, 1.4, z]}>
        <Part geometry={TRIKE.leg} />
      </group>
    ))}
    <Stars starsRef={starsRef} y={3.3} z={1.2} />
  </group>
);

// --- Velociraptor (más o menos del largo del coche)
const RAPTOR_C = { skin: "#c99a5b", stripe: "#2f6f7a", feather: "#3fb0a8", belly: "#ecd3a0", eye: "#ffd23a", claw: "#efe6cf" };
const RAPTOR = {
  body: merge([
    piece("sphere", RAPTOR_C.skin, [0, 1.15, 0], [0.38, 0.42, 0.85], [-0.1, 0, 0]),
    piece("sphere", RAPTOR_C.belly, [0, 1.02, 0.08], [0.3, 0.3, 0.7], [-0.1, 0, 0]),
    [-0.35, 0, 0.35].map((z) => piece("box", RAPTOR_C.stripe, [0, 1.52, z], [0.5, 0.06, 0.12], [-0.1, 0, 0])),
    mirror((m) => piece("cyl", RAPTOR_C.skin, [m * 0.28, 1.1, 0.55], [0.06, 0.4, 0.06], [0.9, 0, m * 0.2])),
    mirror((m) => piece("box", RAPTOR_C.feather, [m * 0.32, 1.05, 0.55], [0.04, 0.3, 0.35], [0.9, 0, m * 0.2])),
  ]),
  head: merge([
    piece("cyl", RAPTOR_C.skin, [0, 0.1, 0.05], [0.14, 0.5, 0.14], [0.7, 0, 0]),
    piece("box", RAPTOR_C.skin, [0, 0.32, 0.38], [0.3, 0.28, 0.66]),
    piece("box", RAPTOR_C.belly, [0, 0.2, 0.42], [0.26, 0.08, 0.6]),
    mirror((m) => piece("sphere", RAPTOR_C.eye, [m * 0.15, 0.4, 0.3], [0.05, 0.06, 0.06])),
    [0, 1, 2].map((i) => piece("cone", RAPTOR_C.feather, [0, 0.5 + i * 0.02, 0.15 - i * 0.12], [0.05, 0.28, 0.05], [-0.6, 0, 0])),
  ]),
  leg: merge([
    piece("sphere", RAPTOR_C.skin, [0, -0.2, 0], [0.18, 0.36, 0.26]),
    piece("cyl", RAPTOR_C.skin, [0, -0.62, -0.1], [0.07, 0.6, 0.07], [0.3, 0, 0]),
    piece("box", RAPTOR_C.skin, [0, -0.98, 0.08], [0.16, 0.08, 0.36]),
    piece("cone", RAPTOR_C.claw, [0.08, -0.9, 0.04], [0.04, 0.18, 0.04], [-0.6, 0, 0]),
  ]),
  tail: merge([
    piece("cone", RAPTOR_C.skin, [0, 0, -1.0], [0.25, 2.0, 0.26], BACK),
    [-0.5, -1.0, -1.5].map((z) => piece("box", RAPTOR_C.stripe, [0, 0.08, z], [0.24 + z * 0.08, 0.05, 0.1])),
    piece("box", RAPTOR_C.feather, [0, 0, -1.95], [0.25, 0.03, 0.4]),
  ]),
};

export const RaptorModel = ({ bodyRef, headRef, tailRef, legLRef, legRRef, starsRef }) => (
  <group>
    <group ref={bodyRef}>
      <Part geometry={RAPTOR.body} />
      <group ref={headRef} position={[0, 1.3, 0.72]}>
        <Part geometry={RAPTOR.head} />
      </group>
      <group ref={tailRef} position={[0, 1.2, -0.75]}>
        <Part geometry={RAPTOR.tail} />
      </group>
    </group>
    <group ref={legLRef} position={[0.2, 1.05, -0.1]}>
      <Part geometry={RAPTOR.leg} />
    </group>
    <group ref={legRRef} position={[-0.2, 1.05, -0.1]}>
      <Part geometry={RAPTOR.leg} />
    </group>
    <Stars starsRef={starsRef} y={2.1} z={0.6} scale={0.8} />
  </group>
);

// --- Pteranodon (envergadura de unos 6)
const PTERO_C = { body: "#7a5a48", wing: "#b8643a", crest: "#d9472b", beak: "#e8c27a" };
const PTERO = {
  body: merge([
    piece("sphere", PTERO_C.body, [0, 0, 0], [0.3, 0.28, 0.8]),
    piece("sphere", PTERO_C.body, [0, 0.12, 0.85], [0.2, 0.2, 0.3]),
    piece("cone", PTERO_C.beak, [0, 0.08, 1.6], [0.1, 1.2, 0.1], FWD),
    piece("cone", PTERO_C.crest, [0, 0.3, 0.45], [0.08, 0.9, 0.06], [-HALF_PI - 0.35, 0, 0]),
    piece("cone", PTERO_C.body, [0, 0, -1.0], [0.08, 0.6, 0.08], BACK),
  ]),
  wing: merge([
    piece("box", PTERO_C.wing, [1.45, 0, -0.15], [2.9, 0.05, 1.0]),
    piece("cone", PTERO_C.wing, [3.1, 0, -0.1], [0.4, 0.6, 0.02], [0, 0, -HALF_PI]),
    piece("cyl", PTERO_C.body, [1.45, 0.03, 0.32], [0.05, 2.9, 0.05], [0, 0, HALF_PI]),
  ]),
};

export const PteroModel = ({ wingLRef, wingRRef }) => (
  <group scale={0.9}>
    <Part geometry={PTERO.body} />
    <group ref={wingLRef} position={[0.22, 0.05, 0.2]}>
      <Part geometry={PTERO.wing} material={WING_MATERIAL} />
    </group>
    <group ref={wingRRef} position={[-0.22, 0.05, 0.2]} scale={[-1, 1, 1]}>
      <Part geometry={PTERO.wing} material={WING_MATERIAL} />
    </group>
  </group>
);

// --- Anquilosaurio: bajo, ancho y acorazado, con maza en la cola
const ANKY_C = { skin: "#7d6a4a", plate: "#5a4a35", spike: "#d8cdb0", belly: "#a8946a" };
const ANKY = {
  body: merge([
    piece("sphere", ANKY_C.skin, [0, 1.15, 0], [1.4, 0.85, 2.2]),
    piece("sphere", ANKY_C.belly, [0, 0.85, 0], [1.2, 0.5, 1.9]),
    // Placas del lomo en filas
    [-1.3, -0.65, 0, 0.65, 1.3].flatMap((z) =>
      [-0.7, 0, 0.7].map((x) => piece("sphere", ANKY_C.plate, [x, 1.85 - Math.abs(x) * 0.35 - Math.abs(z) * 0.12, z], [0.28, 0.12, 0.28]))
    ),
    // Púas de los costados
    [-1.4, -0.7, 0, 0.7, 1.4].flatMap((z) =>
      mirror((m) => piece("cone", ANKY_C.spike, [m * 1.38, 1.15, z], [0.16, 0.6, 0.16], [0, 0, -m * HALF_PI]))
    ),
    // Cabeza con cuernos
    piece("box", ANKY_C.skin, [0, 0.95, 2.3], [0.9, 0.55, 0.85]),
    piece("box", ANKY_C.plate, [0, 1.25, 2.25], [0.95, 0.12, 0.8]),
    mirror((m) => piece("cone", ANKY_C.spike, [m * 0.5, 1.2, 2.0], [0.12, 0.35, 0.12], [0, 0, -m * 1.2])),
    mirror((m) => piece("sphere", "#111111", [m * 0.46, 1.05, 2.5], [0.07, 0.07, 0.07])),
  ]),
  leg: merge([piece("cyl", ANKY_C.skin, [0, -0.4, 0], [0.3, 0.8, 0.3]), piece("sphere", ANKY_C.plate, [0, -0.8, 0.05], [0.34, 0.14, 0.4])]),
  tail: merge([
    piece("cone", ANKY_C.skin, [0, 0, -1.3], [0.45, 2.6, 0.45], BACK),
    piece("sphere", ANKY_C.plate, [0, 0, -2.75], [0.62, 0.4, 0.55]),
    mirror((m) => piece("sphere", ANKY_C.plate, [m * 0.45, 0, -2.75], [0.35, 0.32, 0.4])),
  ]),
};

export const AnkyModel = ({ tailRef, legFLRef, legFRRef, legBLRef, legBRRef }) => (
  <group>
    <Part geometry={ANKY.body} />
    <group ref={tailRef} position={[0, 1.15, -2.0]}>
      <Part geometry={ANKY.tail} />
    </group>
    {[
      [0.85, 1.2, legFLRef],
      [-0.85, 1.2, legFRRef],
      [0.9, -1.2, legBLRef],
      [-0.9, -1.2, legBRRef],
    ].map(([x, z, legRef], i) => (
      <group key={i} ref={legRef} position={[x, 0.85, z]}>
        <Part geometry={ANKY.leg} />
      </group>
    ))}
  </group>
);

// Estrellas de mareo (como las de los aliens)
const STAR_ANGLES = [0, (Math.PI * 2) / 3, (Math.PI * 4) / 3];
const STAR = new OctahedronGeometry(0.13);
const Stars = ({ starsRef, y, z = 0, scale = 1 }) => (
  <group ref={starsRef} position={[0, y, z]} scale={scale} visible={false}>
    {STAR_ANGLES.map((a) => (
      <mesh key={a} geometry={STAR} material={getNeonMaterial("#ffe14d", 3)} position={[Math.cos(a) * 0.5, 0, Math.sin(a) * 0.5]} />
    ))}
  </group>
);

// --- Plesiosaurio: nada bajo el agua y a ratos saca el cuello (neckRef gira en x)
const PLESIO_C = { skin: "#3d5f73", dark: "#28414f", belly: "#a9c4c9", eye: "#111111" };
const PLESIO = {
  body: merge([
    piece("sphere", PLESIO_C.skin, [0, 0, 0], [0.95, 0.6, 1.7]),
    piece("sphere", PLESIO_C.belly, [0, -0.18, 0.1], [0.8, 0.42, 1.45]),
    piece("cone", PLESIO_C.skin, [0, 0, -2.2], [0.45, 1.6, 0.35], BACK),
  ]),
  neck: merge([
    [0, 1, 2, 3].map((k) => piece("cyl", PLESIO_C.skin, [0, 0, 0.45 + k * 0.75], [0.3 - k * 0.04, 0.85, 0.3 - k * 0.04], FWD)),
    piece("box", PLESIO_C.skin, [0, 0.05, 3.55], [0.34, 0.3, 0.7]),
    piece("box", PLESIO_C.dark, [0, -0.06, 3.85], [0.24, 0.12, 0.5]),
    mirror((m) => piece("sphere", PLESIO_C.eye, [m * 0.17, 0.14, 3.6], [0.05, 0.05, 0.05])),
  ]),
  flipper: merge([piece("sphere", PLESIO_C.dark, [0.75, 0, 0], [0.8, 0.07, 0.32])]),
};

export const PlesioModel = ({ neckRef, flipFLRef, flipFRRef, flipBLRef, flipBRRef }) => (
  <group>
    <Part geometry={PLESIO.body} />
    <group ref={neckRef} position={[0, 0.15, 1.3]}>
      <Part geometry={PLESIO.neck} />
    </group>
    <group ref={flipFLRef} position={[0.6, -0.1, 0.7]}>
      <Part geometry={PLESIO.flipper} />
    </group>
    <group ref={flipFRRef} position={[-0.6, -0.1, 0.7]} scale={[-1, 1, 1]}>
      <Part geometry={PLESIO.flipper} />
    </group>
    <group ref={flipBLRef} position={[0.55, -0.1, -0.8]} scale={0.8}>
      <Part geometry={PLESIO.flipper} />
    </group>
    <group ref={flipBRRef} position={[-0.55, -0.1, -0.8]} scale={[-0.8, 0.8, 0.8]}>
      <Part geometry={PLESIO.flipper} />
    </group>
  </group>
);
