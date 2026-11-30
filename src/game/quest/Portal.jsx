import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { CuboidCollider, CylinderCollider, RigidBody } from "@react-three/rapier";
import {
  AdditiveBlending,
  BoxGeometry,
  CircleGeometry,
  Color,
  DoubleSide,
  MeshBasicMaterial,
  PlaneGeometry,
  ShaderMaterial,
} from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { groups } from "../config/collisionGroups";
import {
  ACTIVATION_OFFSET,
  ACTIVATION_RADIUS,
  ARCH_CENTER_Y,
  ARCH_DEPTH,
  ARCH_INNER,
  ARCH_OUTER,
  INSTALL_TIME,
  PIECES,
  PORTAL_POS,
  PORTAL_YAW,
} from "../config/quest";
import { useGameStore } from "../store/useGameStore";
import { getGlowTexture, neon } from "../world/materials";
import { PieceModel } from "./pieceModels";
import { getGlyphMaterial, getStoneMaterial } from "./questMaterials";
import { crossArch, enterActivation } from "./questLogic";
import { getRuneTexture } from "./questTextures";

// Arco de piedra del portal: anillo de bloques con clave (tridente), placas con
// la ola, 5 encajes para las piezas, runas que se encienden por tramos y un
// vórtice que se abre al encenderlo. Coordenadas locales: el anillo está en el
// plano XY y +z mira hacia el muelle.

const BLOCKS = 16;
const R_MID = (ARCH_INNER + ARCH_OUTER) / 2;
const RADIAL = ARCH_OUTER - ARCH_INNER;
const RUNE_ARCS = 5;
const SOCKET_ANGLES = [165, 127.5, 90, 52.5, 15].map((d) => (d * Math.PI) / 180);
const SOCKET_R = ARCH_INNER - 0.5;
const RUNE_COLOR = new Color("#3ad8ff");

// Bloques visibles (los de abajo quedan enterrados en la meseta), de izquierda a derecha
const blockAngles = Array.from({ length: BLOCKS }, (_, k) => Math.PI * 1.25 - (k / BLOCKS) * Math.PI * 2).filter(
  (a) => ARCH_CENTER_Y + Math.sin(a) * R_MID > -0.4
);

const placeOnRing = (g, angle, radius, z = 0) => {
  g.translate(0, radius, z);
  g.rotateZ(angle - Math.PI / 2);
  g.translate(0, ARCH_CENTER_Y, 0);
  return g;
};

const createArch = () => {
  const width = ((Math.PI * 2 * R_MID) / BLOCKS) * 0.95;
  const stones = blockAngles.map((a, k) => {
    const g = new BoxGeometry(width * (1 + (k % 3) * 0.04), RADIAL * (1 + (k % 2) * 0.08), ARCH_DEPTH * (1 + (k % 4) * 0.05));
    return placeOnRing(g, a, R_MID);
  });
  // Clave: más grande y sobresale
  const key = new BoxGeometry(width * 1.5, RADIAL * 1.5, ARCH_DEPTH * 1.35);
  stones.push(placeOnRing(key, Math.PI / 2, R_MID + 0.25));
  // Basas a los lados
  [-1, 1].forEach((side) => {
    const base = new BoxGeometry(1.8, 1.4, ARCH_DEPTH * 1.5);
    base.translate(side * (ARCH_INNER + 0.9), 0.5, 0);
    stones.push(base);
  });
  // Runas: una placa por cara de cada bloque, agrupadas en 5 tramos
  const runes = Array.from({ length: RUNE_ARCS }, () => []);
  blockAngles.forEach((a, k) => {
    const arc = Math.min(RUNE_ARCS - 1, Math.floor((k / blockAngles.length) * RUNE_ARCS));
    [1, -1].forEach((side) => {
      const plane = new PlaneGeometry(width * 0.82, RADIAL * 0.5);
      if (side < 0) plane.rotateY(Math.PI);
      runes[arc].push(placeOnRing(plane, a, R_MID, side * (ARCH_DEPTH / 2 + 0.02)));
    });
  });
  return {
    stone: mergeGeometries(stones.map((g) => g.toNonIndexed())),
    runes: runes.map((list) => mergeGeometries(list)),
  };
};

const ARCH = createArch();
const KEY_PLAQUE = new PlaneGeometry(1.1, 1.1);
const SIDE_PLAQUE = new PlaneGeometry(0.95, 0.95);
const SOCKET_PLATE = new PlaneGeometry(0.7, 0.7);
const VORTEX = new CircleGeometry(ARCH_INNER - 0.05, 64);
const HALO = new PlaneGeometry(ARCH_OUTER * 3.2, ARCH_OUTER * 3.2);

const createRuneMaterial = () =>
  new MeshBasicMaterial({
    map: getRuneTexture(),
    color: RUNE_COLOR.clone(),
    transparent: true,
    blending: AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });

const createVortexMaterial = () =>
  new ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uOpen: { value: 0 } },
    vertexShader: `varying vec2 vUv;
      void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `varying vec2 vUv;
      uniform float uTime;
      uniform float uOpen;
      void main() {
        vec2 p = vUv * 2.0 - 1.0;
        float r = length(p);
        float a = atan(p.y, p.x);
        float bands = 0.5 + 0.5 * sin(a * 3.0 + r * 9.0 - uTime * 3.0);
        float fine = 0.5 + 0.5 * sin(a * 5.0 - r * 15.0 - uTime * 4.3);
        float core = smoothstep(0.55, 0.0, r);
        float edge = smoothstep(1.0, 0.86, r);
        vec3 deep = vec3(0.02, 0.22, 0.55);
        vec3 cyan = vec3(0.25, 0.95, 1.25);
        vec3 col = mix(deep, cyan, bands * 0.7 + fine * 0.3) + core * vec3(0.7, 1.1, 1.3);
        col += smoothstep(0.78, 0.97, r) * edge * vec3(0.5, 1.3, 1.5);
        float alpha = edge * (0.55 + 0.45 * bands) * uOpen;
        gl_FragColor = vec4(col * alpha * 1.5, alpha);
      }`,
    transparent: true,
    blending: AdditiveBlending,
    depthWrite: false,
    side: DoubleSide,
    forceSinglePass: true,
    toneMapped: false,
  });

const socketPosition = (i) => [Math.cos(SOCKET_ANGLES[i]) * SOCKET_R, ARCH_CENTER_Y + Math.sin(SOCKET_ANGLES[i]) * SOCKET_R, 0];

// Nivel de las runas de cada tramo según el estado del portal
const runeLevel = (portal, ringsDone, arc, t) => {
  if (portal === "on") return 2.4 + Math.sin(t * 3 + arc) * 0.3;
  if (portal === "charged") return 1.5 + Math.sin(t * 8 + arc) * 0.5;
  if (portal === "charging") return arc < ringsDone ? 1.6 : 0.3 + Math.sin(t * 4 + arc) * 0.12;
  if (portal === "installed") return 0.35;
  return 0.12;
};

const easeOut = (k) => 1 - Math.pow(1 - k, 3);
const timeNow = () => performance.now();

// Arco con su estado: `portal` (off | installed | charging | charged | on),
// `ringsDone` (número), `pieces` (ids recogidos), `installedAt`, `portalOnAt`
export const PortalArch = ({ portal, ringsDone = 0, pieces = [], installedAt = 0, portalOnAt = 0 }) => {
  const runeMaterials = useMemo(() => Array.from({ length: RUNE_ARCS }, createRuneMaterial), []);
  const plaqueMaterials = useMemo(
    () => ({ key: getGlyphMaterial("trident", "#3ad8ff", 1).clone(), side: getGlyphMaterial("wave", "#3ad8ff", 1).clone() }),
    []
  );
  const vortexMaterial = useMemo(() => createVortexMaterial(), []);
  const haloMaterial = useMemo(
    () =>
      new MeshBasicMaterial({
        map: getGlowTexture(),
        color: neon("#3ad8ff", 1.2),
        transparent: true,
        opacity: 0,
        blending: AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
        side: DoubleSide,
        forceSinglePass: true,
      }),
    []
  );
  const sockets = useRef([]);
  const runes = useRef([]);
  const keyPlaque = useRef(null);
  const sidePlaque = useRef(null);
  const vortex = useRef(null);
  const halo = useRef(null);
  const installed = portal !== "off";

  // Los materiales se animan a través de las refs de sus mallas
  useFrame((state) => {
    const t = state.clock.elapsedTime;
    const now = timeNow();
    runes.current.forEach((mesh, arc) => {
      if (mesh) mesh.material.color.copy(RUNE_COLOR).multiplyScalar(runeLevel(portal, ringsDone, arc, t));
    });
    const glyphLevel = portal === "on" ? 2.6 : portal === "off" ? 0.35 : 1.1;
    keyPlaque.current?.material.color.copy(RUNE_COLOR).multiplyScalar(glyphLevel);
    sidePlaque.current?.material.color.copy(RUNE_COLOR).multiplyScalar(glyphLevel);

    // Vórtice: se abre en 1.2 s al encenderse
    const open = portal === "on" ? easeOut(Math.min(1, (now - portalOnAt) / 1200)) : 0;
    if (vortex.current) {
      vortex.current.material.uniforms.uTime.value = t;
      vortex.current.material.uniforms.uOpen.value = open;
      vortex.current.visible = open > 0.001;
      vortex.current.scale.setScalar(Math.max(0.001, open));
    }
    if (halo.current) {
      halo.current.material.opacity =
        portal === "on" ? 0.55 * open : portal === "charged" ? 0.18 + Math.sin(t * 6) * 0.06 : 0;
    }

    // Piezas en los encajes: vuelan desde la plaza al instalarse
    if (installed) {
      const k = Math.min(1, (now - installedAt) / (INSTALL_TIME * 1000));
      sockets.current.forEach((s, i) => {
        if (!s) return;
        const [sx, sy] = socketPosition(i);
        const e = easeOut(Math.min(1, k * 1.25 - i * 0.05));
        const fromX = (i - 2) * 0.5;
        s.position.set(fromX + (sx - fromX) * e, 1 + (sy - 1) * e + Math.sin(Math.PI * e) * 1.5, ACTIVATION_OFFSET * (1 - e) + 0.35 * e);
        s.rotation.y = t * 0.8 + i;
      });
    }
  });

  return (
    <group>
      <mesh geometry={ARCH.stone} material={getStoneMaterial()} />
      {ARCH.runes.map((g, arc) => (
        <mesh
          key={arc}
          geometry={g}
          material={runeMaterials[arc]}
          ref={(el) => {
            runes.current[arc] = el;
          }}
        />
      ))}
      {/* Tridente en la clave y olas a los lados, por delante y por detrás */}
      {[1, -1].map((side) => (
        <group key={side} rotation={[0, side > 0 ? 0 : Math.PI, 0]}>
          <mesh
            ref={side > 0 ? keyPlaque : undefined}
            geometry={KEY_PLAQUE}
            material={plaqueMaterials.key}
            position={[0, ARCH_CENTER_Y + R_MID + 0.25, ARCH_DEPTH * 0.68 + 0.03]}
          />
          {[-1, 1].map((x) => (
            <mesh
              key={x}
              ref={side > 0 && x > 0 ? sidePlaque : undefined}
              geometry={SIDE_PLAQUE}
              material={plaqueMaterials.side}
              position={[x * R_MID, ARCH_CENTER_Y, ARCH_DEPTH / 2 + 0.04]}
            />
          ))}
        </group>
      ))}
      {/* Encajes: el glifo de cada pieza (brilla si ya se tiene) o la pieza puesta */}
      {PIECES.map((p, i) => {
        const [sx, sy] = socketPosition(i);
        return installed ? (
          <PieceModel
            key={p.id}
            id={p.id}
            scale={0.6}
            ref={(el) => {
              sockets.current[i] = el;
            }}
          />
        ) : (
          <mesh
            key={p.id}
            geometry={SOCKET_PLATE}
            material={getGlyphMaterial(p.glyph, p.color, pieces.includes(p.id) ? 2 : 0.35)}
            position={[sx, sy, 0]}
          />
        );
      })}
      <mesh ref={vortex} geometry={VORTEX} material={vortexMaterial} position={[0, ARCH_CENTER_Y, 0]} visible={false} />
      <mesh ref={halo} geometry={HALO} material={haloMaterial} position={[0, ARCH_CENTER_Y, -0.2]} />
      {/* Basas sólidas a los lados: el coche solo cruza por el hueco */}
      <RigidBody type="fixed" colliders={false}>
        {[-1, 1].map((side) => (
          <CuboidCollider
            key={side}
            args={[1.15, 1.4, ARCH_DEPTH * 0.6]}
            position={[side * (ARCH_INNER - 0.75 + 1.15), 1.4, 0]}
            collisionGroups={groups.building}
          />
        ))}
      </RigidBody>
    </group>
  );
};

// Portal de la micro isla: el arco con el estado de la misión y sus sensores
const IslandPortal = () => {
  const portal = useGameStore((s) => s.portal);
  const ringsDone = useGameStore((s) => s.ringsDone.length);
  const pieces = useGameStore((s) => s.pieces);
  const installedAt = useGameStore((s) => s.installedAt);
  const portalOnAt = useGameStore((s) => s.portalOnAt);

  return (
    <group position={PORTAL_POS} rotation={[0, PORTAL_YAW, 0]}>
      <PortalArch portal={portal} ringsDone={ringsDone} pieces={pieces} installedAt={installedAt} portalOnAt={portalOnAt} />
      <RigidBody type="fixed" colliders={false}>
        {/* Plaza de activación, delante del arco */}
        <CylinderCollider
          sensor
          args={[1.5, ACTIVATION_RADIUS]}
          position={[0, 1.2, ACTIVATION_OFFSET]}
          collisionGroups={groups.sensor}
          onIntersectionEnter={({ other }) => enterActivation(other)}
        />
        {/* Hueco del arco */}
        <CuboidCollider
          sensor
          args={[ARCH_INNER - 0.9, 1.3, 0.25]}
          position={[0, 1.3, 0]}
          collisionGroups={groups.sensor}
          onIntersectionEnter={({ other }) => crossArch(other)}
        />
      </RigidBody>
    </group>
  );
};

export default IslandPortal;
