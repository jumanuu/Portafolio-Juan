import { useLayoutEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import {
  AdditiveBlending,
  BoxGeometry,
  BufferGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DoubleSide,
  Float32BufferAttribute,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Object3D,
  RingGeometry,
  SphereGeometry,
} from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { WATER_LEVEL } from "../config/islandShape";
import { avoidMicro, moatPoint, sea, seaPoint } from "../config/seaLayout";
import { useGameStore } from "../store/useGameStore";

const dummy = new Object3D();
const tint = new Color();
const flap = { uTime: { value: 0 } };

// --- Geometrías ---------------------------------------------------------------

// Pez: cuerpo ovalado y aleta caudal vertical
const createFish = () => {
  const body = new SphereGeometry(1, 8, 6);
  body.scale(0.16, 0.2, 0.5);
  const tail = new ConeGeometry(0.22, 0.34, 4);
  tail.rotateX(Math.PI / 2);
  tail.scale(0.15, 1, 1);
  tail.translate(0, 0, -0.62);
  return mergeGeometries([body, tail]);
};

// Medusa: campana (media esfera) y tentáculos colgando
const createBell = () => new SphereGeometry(0.6, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2);
const createTentacles = () =>
  mergeGeometries(
    Array.from({ length: 7 }, (_, i) => {
      const a = (i / 7) * Math.PI * 2;
      const len = 1.1 + (i % 3) * 0.35;
      const g = new CylinderGeometry(0.03, 0.008, len, 4);
      g.translate(Math.cos(a) * 0.35, -len / 2, Math.sin(a) * 0.35);
      return g;
    })
  );

// Manta: rombo con un bulto en el centro y cola larga; las alas aletean en el shader
const createManta = () => {
  const N = [0, 0, 1.1];
  const L = [-1.7, 0, -0.2];
  const R = [1.7, 0, -0.2];
  const B = [0, 0, -0.8];
  const top = [0, 0.18, 0.1];
  const bottom = [0, -0.1, 0.1];
  const pos = [
    ...N, ...L, ...top, ...L, ...B, ...top, ...B, ...R, ...top, ...R, ...N, ...top,
    ...L, ...N, ...bottom, ...B, ...L, ...bottom, ...R, ...B, ...bottom, ...N, ...R, ...bottom,
    -0.06, 0, -0.75, 0.06, 0, -0.75, 0, 0, -2.6,
  ];
  const g = new BufferGeometry();
  g.setAttribute("position", new Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
};

// Delfín: cuerpo, hocico, aleta dorsal y cola horizontal
const createDolphin = () => {
  const body = new SphereGeometry(1, 12, 8);
  body.scale(0.34, 0.34, 1.15);
  const snout = new ConeGeometry(0.1, 0.5, 6);
  snout.rotateX(Math.PI / 2);
  snout.translate(0, -0.05, 1.3);
  const fin = new ConeGeometry(0.18, 0.45, 4);
  fin.scale(0.25, 1, 1);
  fin.rotateX(-0.5);
  fin.translate(0, 0.42, -0.1);
  const fluke = new BoxGeometry(0.9, 0.05, 0.3);
  fluke.translate(0, 0, -1.25);
  const parts = [body, snout, fin, fluke].map((g) => (g.index ? g.toNonIndexed() : g));
  parts.forEach((g) => g.deleteAttribute("uv"));
  return mergeGeometries(parts);
};

const FISH_GEOMETRY = createFish();
const BELL_GEOMETRY = createBell();
const TENTACLE_GEOMETRY = createTentacles();
const MANTA_GEOMETRY = createManta();
const DOLPHIN_GEOMETRY = createDolphin();
const RIPPLE_GEOMETRY = new RingGeometry(0.7, 1, 24);

// --- Materiales ---------------------------------------------------------------

// Peces neón: el color de cada banco brilla con el bloom
const FISH_MATERIAL = new MeshBasicMaterial({ color: "#ffffff", toneMapped: false });
const glowMaterial = (opacity) =>
  new MeshBasicMaterial({
    color: "#ffffff",
    toneMapped: false,
    transparent: true,
    opacity,
    blending: AdditiveBlending,
    depthWrite: false,
    side: DoubleSide,
    forceSinglePass: true,
  });
const BELL_MATERIAL = glowMaterial(0.6);
const TENTACLE_MATERIAL = glowMaterial(0.4);
const createMantaMaterial = () => {
  const material = new MeshStandardMaterial({
    color: "#1e2c50",
    emissive: "#2a5aff",
    emissiveIntensity: 0.35,
    roughness: 0.6,
    side: DoubleSide,
    forceSinglePass: true,
  });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = flap.uTime;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nuniform float uTime;")
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
        float phase = instanceMatrix[3].x * 0.2 + instanceMatrix[3].z * 0.1;
        transformed.y += sin(uTime * 2.2 + phase - position.z * 0.8) * abs(position.x) * 0.3;
        transformed.y += sin(uTime * 3.0 + phase + position.z) * max(-position.z - 0.8, 0.0) * 0.12;`
      );
  };
  return material;
};
const MANTA_MATERIAL = createMantaMaterial();
const DOLPHIN_MATERIAL = new MeshStandardMaterial({
  color: "#7a9ac8",
  emissive: "#1f4a8a",
  emissiveIntensity: 0.55,
  roughness: 0.35,
  metalness: 0.2,
});
const RIPPLE_MATERIAL = new MeshBasicMaterial({
  color: new Color("#bff8ff").multiplyScalar(1.3),
  toneMapped: false,
  transparent: true,
  blending: AdditiveBlending,
  depthWrite: false,
  side: DoubleSide,
  forceSinglePass: true,
});

// --- Rutas --------------------------------------------------------------------

// Posición a lo largo de la ruta de un animal: rodea la isla a distancia `d`
// de la orilla (o el foso de Skills). `travel` = distancia recorrida.
const routePoint = (route, travel) => {
  if (route.path === "moat") return moatPoint(route.a0 + travel / route.d, route.d);
  const a = route.a0 + travel / 110;
  return avoidMicro(seaPoint(a, route.d + Math.sin(a * 3 + route.a0) * 3));
};

// Rumbo (yaw) y posición de una ruta en el instante t
const heading = (route, travel, out) => {
  const p = routePoint(route, travel);
  const q = routePoint(route, travel + 0.3 * Math.sign(route.speed || 1));
  out.x = p[0];
  out.z = p[1];
  out.yaw = Math.atan2(q[0] - p[0], q[1] - p[1]);
  return out;
};

const useColors = (ref, colors) =>
  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    colors.forEach((c, i) => mesh.setColorAt(i, tint.set(c).multiplyScalar(1.3)));
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }, [ref, colors]);

// --- Animales -----------------------------------------------------------------

const Fish = ({ schools }) => {
  const mesh = useRef(null);
  const count = schools.reduce((n, s) => n + s.fish.length, 0);
  const colors = useMemo(() => schools.flatMap((s) => s.fish.map(() => s.color)), [schools]);
  const pose = useMemo(() => ({ x: 0, z: 0, yaw: 0 }), []);
  useColors(mesh, colors);

  useFrame((state) => {
    const t = state.clock.elapsedTime;
    let i = 0;
    schools.forEach((s) => {
      const p = heading(s, s.speed * t, pose);
      const sin = Math.sin(p.yaw);
      const cos = Math.cos(p.yaw);
      s.fish.forEach((f) => {
        // Cada pez se desplaza un poco dentro del banco y mueve la cola
        const ox = f.ox + Math.sin(t * 0.9 + f.phase) * 0.3;
        const oz = f.oz + Math.cos(t * 0.7 + f.phase) * 0.4;
        dummy.position.set(p.x + cos * ox + sin * oz, s.y + f.oy + Math.sin(t * 1.7 + f.phase) * 0.12, p.z - sin * ox + cos * oz);
        dummy.rotation.set(0, p.yaw + Math.sin(t * 9 + f.phase) * 0.18, 0);
        dummy.scale.setScalar(f.scale);
        dummy.updateMatrix();
        mesh.current.setMatrixAt(i++, dummy.matrix);
      });
    });
    mesh.current.instanceMatrix.needsUpdate = true;
  });

  return <instancedMesh ref={mesh} args={[FISH_GEOMETRY, FISH_MATERIAL, count]} frustumCulled={false} />;
};

const Jellies = ({ jellies }) => {
  const bells = useRef(null);
  const tentacles = useRef(null);
  const colors = useMemo(() => jellies.map((j) => j.color), [jellies]);
  useColors(bells, colors);
  useColors(tentacles, colors);

  useFrame((state) => {
    const t = state.clock.elapsedTime;
    jellies.forEach((j, i) => {
      // Deriva lenta en círculo, sube y baja, y la campana late
      const a = t * 0.05 * j.drift + j.phase;
      const pulse = Math.sin(t * 2.4 + j.phase);
      const x = j.x + Math.cos(a) * j.drift;
      const z = j.z + Math.sin(a) * j.drift;
      const y = j.y + Math.sin(t * 0.8 + j.phase) * 0.35 + Math.max(pulse, 0) * 0.08;
      dummy.position.set(x, y, z);
      dummy.rotation.set(Math.sin(t * 0.6 + j.phase) * 0.15, 0, Math.cos(t * 0.5 + j.phase) * 0.15);
      dummy.scale.set(j.size * (1 - pulse * 0.08), j.size * (1 + pulse * 0.14), j.size * (1 - pulse * 0.08));
      dummy.updateMatrix();
      bells.current.setMatrixAt(i, dummy.matrix);
      dummy.scale.set(j.size, j.size * (1 - pulse * 0.1), j.size);
      dummy.updateMatrix();
      tentacles.current.setMatrixAt(i, dummy.matrix);
    });
    bells.current.instanceMatrix.needsUpdate = true;
    tentacles.current.instanceMatrix.needsUpdate = true;
  });

  return (
    <>
      <instancedMesh ref={bells} args={[BELL_GEOMETRY, BELL_MATERIAL, jellies.length]} frustumCulled={false} />
      <instancedMesh ref={tentacles} args={[TENTACLE_GEOMETRY, TENTACLE_MATERIAL, jellies.length]} frustumCulled={false} />
    </>
  );
};

const Mantas = ({ mantas }) => {
  const mesh = useRef(null);
  const pose = useMemo(() => ({ x: 0, z: 0, yaw: 0 }), []);

  useFrame((state) => {
    const t = state.clock.elapsedTime;
    flap.uTime.value = t;
    mantas.forEach((m, i) => {
      const p = heading(m, m.speed * t, pose);
      dummy.position.set(p.x, m.y + Math.sin(t * 0.5 + m.phase) * 0.25, p.z);
      // Se inclina un poco en las curvas
      dummy.rotation.set(0, p.yaw, Math.sin(t * 0.4 + m.phase) * 0.15, "YXZ");
      dummy.scale.setScalar(m.size);
      dummy.updateMatrix();
      mesh.current.setMatrixAt(i, dummy.matrix);
    });
    mesh.current.instanceMatrix.needsUpdate = true;
  });

  return <instancedMesh ref={mesh} args={[MANTA_GEOMETRY, MANTA_MATERIAL, mantas.length]} frustumCulled={false} />;
};

// Delfines: nadan bajo la superficie y cada pocos segundos saltan en arco
const JUMP_TIME = 1.3;
const JUMP_HEIGHT = 2.8;
const SWIM_Y = WATER_LEVEL - 0.9;
const RIPPLE_TIME = 0.9;

const Dolphins = ({ dolphins }) => {
  const mesh = useRef(null);
  const ripples = useRef(null);
  const pose = useMemo(() => ({ x: 0, z: 0, yaw: 0 }), []);
  // Último cruce de la superficie de cada delfín: { t, x, z }
  const crossings = useRef(null);

  useFrame((state) => {
    const t = state.clock.elapsedTime;
    if (crossings.current?.length !== dolphins.length) {
      crossings.current = dolphins.map(() => ({ t: -10, x: 0, z: 0, above: false }));
    }
    dolphins.forEach((d, i) => {
      const p = heading(d, d.speed * t, pose);
      const u = ((t + d.offset) % d.period) / JUMP_TIME;
      let y = SWIM_Y + Math.sin(t * 2 + d.offset) * 0.15;
      let pitch = 0;
      if (u < 1) {
        // Arco del salto (y su pendiente para inclinar el cuerpo)
        y = SWIM_Y + Math.sin(Math.PI * u) * JUMP_HEIGHT;
        const slope = (Math.cos(Math.PI * u) * Math.PI * JUMP_HEIGHT) / (JUMP_TIME * d.speed);
        pitch = -Math.atan(slope);
      }
      const above = y > WATER_LEVEL;
      const c = crossings.current[i];
      if (above !== c.above) {
        c.above = above;
        c.t = t;
        c.x = p.x;
        c.z = p.z;
      }
      dummy.position.set(p.x, y, p.z);
      dummy.rotation.set(pitch, p.yaw, 0, "YXZ");
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      mesh.current.setMatrixAt(i, dummy.matrix);

      // Onda en el agua al salir y al entrar
      const age = t - c.t;
      const k = Math.min(age / RIPPLE_TIME, 1);
      dummy.position.set(c.x, WATER_LEVEL + 0.08, c.z);
      dummy.rotation.set(-Math.PI / 2, 0, 0);
      dummy.scale.setScalar(k < 1 ? 0.6 + k * 2.4 : 0);
      dummy.updateMatrix();
      ripples.current.setMatrixAt(i, dummy.matrix);
    });
    mesh.current.instanceMatrix.needsUpdate = true;
    ripples.current.instanceMatrix.needsUpdate = true;
  });

  return (
    <>
      <instancedMesh ref={mesh} args={[DOLPHIN_GEOMETRY, DOLPHIN_MATERIAL, dolphins.length]} frustumCulled={false} />
      <instancedMesh ref={ripples} args={[RIPPLE_GEOMETRY, RIPPLE_MATERIAL, dolphins.length]} frustumCulled={false} />
    </>
  );
};

// Animales del mar: bancos de peces neón, medusas, mantas y delfines.
// Sin física: el coche (en modo submarino) pasa entre ellos.
const SeaLife = () => {
  const lowQuality = useGameStore((s) => s.lowQuality);
  const life = useMemo(
    () => ({
      schools: lowQuality ? sea.schools.filter((_, i) => i % 2 === 0) : sea.schools,
      jellies: lowQuality ? sea.jellies.filter((_, i) => i % 2 === 0) : sea.jellies,
    }),
    [lowQuality]
  );

  return (
    <>
      <Fish key={`f${life.schools.length}`} schools={life.schools} />
      <Jellies key={`j${life.jellies.length}`} jellies={life.jellies} />
      <Mantas mantas={sea.mantas} />
      <Dolphins dolphins={sea.dolphins} />
    </>
  );
};

export default SeaLife;
