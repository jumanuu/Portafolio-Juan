import { useLayoutEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { CylinderCollider, RigidBody } from "@react-three/rapier";
import {
  BufferGeometry,
  Color,
  CylinderGeometry,
  DoubleSide,
  Float32BufferAttribute,
  MeshStandardMaterial,
  Object3D,
  SphereGeometry,
} from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { city } from "../../config/cityLayout";
import { groups } from "../../config/collisionGroups";
import { groundHeight } from "../../config/islandShape";
import { crashAt, useGameStore } from "../../store/useGameStore";
import { useTreeFall } from "./useTreeFall";
import { withGroundAO } from "../bakedShade";
import { getGroundTexture } from "../groundTextures";

const groundY = (x, z) => Math.max(groundHeight(x, z) ?? 0, -0.6);
const sway = { uTime: { value: 0 } };

// Balanceo con el viento en el shader: desplaza los vértices altos según la
// posición de cada instancia (sin coste en la CPU)
const withSway = (material, strength) => {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = sway.uTime;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nuniform float uTime;")
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
        float phase = instanceMatrix[3].x * 0.3 + instanceMatrix[3].z * 0.2;
        float lift = max(position.y, 0.0);
        transformed.x += sin(uTime * 1.3 + phase) * ${strength.toFixed(3)} * lift;
        transformed.z += cos(uTime * 1.1 + phase) * ${(strength * 0.6).toFixed(3)} * lift;`
      );
  };
  return material;
};

// --- Arbustos: grupos de 3 esferas aplanadas, sin collider ------------------

const BUSH_GEOMETRY = new SphereGeometry(1, 12, 8);
const BUSH_LOBES = [
  [0, 0, 1],
  [0.55, -0.15, 0.72],
  [-0.5, 0.2, 0.66],
];

const Bushes = ({ bushes }) => {
  const mesh = useRef(null);
  const material = useMemo(
    () =>
      withSway(
        new MeshStandardMaterial({
          map: getGroundTexture("leaves", [3, 2]),
          color: "#ffffff",
          roughness: 0.8,
          metalness: 0,
          emissive: "#0b2a22",
          emissiveIntensity: 1,
        }),
        0.06
      ),
    []
  );

  useLayoutEffect(() => {
    const dummy = new Object3D();
    const color = new Color();
    let i = 0;
    bushes.forEach((b) => {
      const y = groundY(b.x, b.z);
      const c = Math.cos(b.yaw);
      const s = Math.sin(b.yaw);
      BUSH_LOBES.forEach(([ox, oz, k]) => {
        const size = b.size * k;
        dummy.position.set(b.x + (ox * c - oz * s) * b.size, y + size * 0.45, b.z + (ox * s + oz * c) * b.size);
        dummy.scale.set(size, size * 0.72, size);
        dummy.updateMatrix();
        mesh.current.setMatrixAt(i, dummy.matrix);
        mesh.current.setColorAt(i, color.set(b.glow).multiplyScalar(0.45));
        i++;
      });
    });
    mesh.current.instanceMatrix.needsUpdate = true;
    mesh.current.instanceColor.needsUpdate = true;
    mesh.current.computeBoundingSphere();
  }, [bushes]);

  return <instancedMesh ref={mesh} args={[BUSH_GEOMETRY, material, bushes.length * BUSH_LOBES.length]} />;
};

// --- Palmeras: tronco curvo en segmentos y hojas caídas ----------------------

const PALM_HEIGHT = 5.5;
const PALM_BEND = 1.2;

const trunkPoint = (k) => [PALM_BEND * k * k, PALM_HEIGHT * k];

const createTrunk = () => {
  const parts = [];
  const segments = 7;
  for (let i = 0; i < segments; i++) {
    const [x0, y0] = trunkPoint(i / segments);
    const [x1, y1] = trunkPoint((i + 1) / segments);
    const len = Math.hypot(x1 - x0, y1 - y0);
    const g = new CylinderGeometry(0.15 - i * 0.008, 0.2 - i * 0.008, len * 1.04, 7);
    g.rotateZ(-Math.atan2(x1 - x0, y1 - y0));
    g.translate((x0 + x1) / 2, (y0 + y1) / 2, 0);
    parts.push(g);
  }
  return mergeGeometries(parts);
};

// Hoja: dos tramos (sube y luego cae), en forma de rombo alargado
const createFronds = () => {
  const [tx, ty] = trunkPoint(1);
  const pos = [];
  const uv = [];
  const leaves = 7;
  for (let i = 0; i < leaves; i++) {
    const a = (i / leaves) * Math.PI * 2;
    const dx = Math.cos(a);
    const dz = Math.sin(a);
    const sx = -dz;
    const sz = dx;
    const p = (r, y, w) => [tx + dx * r + sx * w, ty + y, dz * r + sz * w];
    const base = p(0, 0, 0);
    const midL = p(1.2, 0.35, 0.38);
    const midR = p(1.2, 0.35, -0.38);
    const tip = p(2.5, -0.7, 0);
    pos.push(...base, ...midL, ...midR, ...midR, ...midL, ...tip);
    uv.push(0.5, 0, 0, 0.5, 1, 0.5, 1, 0.5, 0, 0.5, 0.5, 1);
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  return g;
};

const TRUNK_GEOMETRY = createTrunk();
const FROND_GEOMETRY = createFronds();
const PALM_BARK = getGroundTexture("bark", [1, 4]);
const TRUNK_MATERIAL = withGroundAO(
  new MeshStandardMaterial({
    map: PALM_BARK,
    color: "#a08aa0",
    emissiveMap: PALM_BARK,
    emissive: "#5a3a50",
    emissiveIntensity: 0.3,
    roughness: 0.85,
  }),
  { height: 1.4, min: 0.45 }
);

const Palms = ({ palms }) => {
  const trunks = useRef(null);
  const fronds = useRef(null);
  const hitPalm = useTreeFall([trunks, fronds]);
  const frondMaterial = useMemo(
    () =>
      withSway(
        new MeshStandardMaterial({
          map: getGroundTexture("leaves", [1, 1]),
          color: "#1d7a52",
          emissive: new Color("#39ff88"),
          emissiveIntensity: 0.28,
          roughness: 0.6,
          side: DoubleSide,
        }),
        0.015
      ),
    []
  );

  useLayoutEffect(() => {
    const dummy = new Object3D();
    palms.forEach((p, i) => {
      // La palmera se inclina hacia +x local: el yaw la orienta (hacia el mar en la playa)
      dummy.position.set(p.x, groundY(p.x, p.z) - 0.1, p.z);
      dummy.rotation.set(0, p.yaw - Math.PI / 2, 0);
      dummy.scale.setScalar(p.height / PALM_HEIGHT);
      dummy.updateMatrix();
      trunks.current.setMatrixAt(i, dummy.matrix);
      fronds.current.setMatrixAt(i, dummy.matrix);
    });
    trunks.current.instanceMatrix.needsUpdate = true;
    fronds.current.instanceMatrix.needsUpdate = true;
    trunks.current.computeBoundingSphere();
    fronds.current.computeBoundingSphere();
  }, [palms]);

  return (
    <>
      <RigidBody type="fixed" colliders={false}>
        {palms.map((p, i) => (
          <CylinderCollider
            key={i}
            args={[1.2, 0.3]}
            position={[p.x, groundY(p.x, p.z) + 1.2, p.z]}
            collisionGroups={groups.building}
            onCollisionEnter={(e) => hitPalm(e, i, p.x, groundY(p.x, p.z), p.z) || crashAt(p.x, p.z, e.other)}
          />
        ))}
      </RigidBody>
      <instancedMesh ref={trunks} args={[TRUNK_GEOMETRY, TRUNK_MATERIAL, palms.length]} />
      <instancedMesh ref={fronds} args={[FROND_GEOMETRY, frondMaterial, palms.length]} />
    </>
  );
};

const Vegetation = () => {
  const lowQuality = useGameStore((s) => s.lowQuality);
  const bushes = useMemo(() => (lowQuality ? city.bushes.filter((_, i) => i % 2 === 0) : city.bushes), [lowQuality]);

  useFrame((state) => {
    sway.uTime.value = state.clock.elapsedTime;
  });

  return (
    <>
      <Bushes key={bushes.length} bushes={bushes} />
      <Palms palms={city.palms} />
    </>
  );
};

export default Vegetation;
