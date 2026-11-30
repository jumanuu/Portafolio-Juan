import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import {
  CatmullRomCurve3,
  ConeGeometry,
  CylinderGeometry,
  DodecahedronGeometry,
  OctahedronGeometry,
  PlaneGeometry,
  SphereGeometry,
  TetrahedronGeometry,
  TorusGeometry,
  TubeGeometry,
  Vector3,
} from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { PIECE_BY_ID } from "../config/quest";
import { getBeamMaterial, getGlyphMaterial, getGlowMaterial, getGlassMaterial, getStoneMaterial } from "./questMaterials";

// Modelos de las 5 piezas (inspirados en la imagen de referencia), su pedestal
// de roca con el glifo y el haz de luz que las señala de lejos. Miden ~1 de alto.

// --- Geometrías compartidas
const G = {
  orb: new SphereGeometry(0.36, 20, 14),
  droplet: new SphereGeometry(0.06, 8, 6),
  ringArc: new TorusGeometry(0.6, 0.11, 6, 10, Math.PI * 0.52),
  crystal: (() => {
    const g = new OctahedronGeometry(0.36, 0);
    g.scale(1, 2, 1);
    return g;
  })(),
  shard: (() => {
    const g = new TetrahedronGeometry(0.22, 0);
    g.scale(0.7, 1.8, 0.7);
    return g;
  })(),
  core: new SphereGeometry(0.33, 16, 12),
  chunk: new DodecahedronGeometry(0.19, 0),
  fragment: new DodecahedronGeometry(0.09, 0),
  ribbon: (() => {
    // Cinta helicoidal alrededor del orbe
    const pts = Array.from({ length: 40 }, (_, i) => {
      const t = i / 39;
      const a = t * Math.PI * 3;
      const r = 0.5 + Math.sin(t * Math.PI) * 0.12;
      return new Vector3(Math.cos(a) * r, (t - 0.5) * 1.1, Math.sin(a) * r);
    });
    return new TubeGeometry(new CatmullRomCurve3(pts), 60, 0.025, 5, false);
  })(),
  star: (() => {
    // Estrella de cristal: cuatro puntas largas y cuatro cortas en diagonal
    const parts = [];
    [
      [0, 0.55, 0.5],
      [Math.PI, 0.55, 0.5],
      [Math.PI / 2, 0.38, 0.42],
      [-Math.PI / 2, 0.38, 0.42],
      [Math.PI / 4, 0.22, 0.3],
      [-Math.PI / 4, 0.22, 0.3],
      [(3 * Math.PI) / 4, 0.22, 0.3],
      [(-3 * Math.PI) / 4, 0.22, 0.3],
    ].forEach(([rot, len, width]) => {
      const g = new ConeGeometry(width * 0.32, len, 4);
      g.translate(0, len / 2, 0);
      g.rotateZ(rot);
      parts.push(g);
    });
    parts.push(new OctahedronGeometry(0.16, 0));
    return mergeGeometries(parts.map((p) => (p.index ? p.toNonIndexed() : p)));
  })(),
  halo: new TorusGeometry(0.62, 0.018, 6, 48),
};

const useSpin = (ref, speed) =>
  useFrame((_, delta) => {
    if (ref.current) ref.current.rotation.y += Math.min(delta, 0.1) * speed;
  });

const TideCore = ({ color }) => {
  const ring = useRef(null);
  const drops = useRef(null);
  useSpin(ring, 0.6);
  useSpin(drops, -1.6);
  return (
    <>
      <mesh geometry={G.orb} material={getGlassMaterial(color, 1.6)} />
      <group ref={ring} rotation={[0.35, 0, 0.2]}>
        {[0, 1, 2].map((k) => (
          <mesh key={k} geometry={G.ringArc} material={getStoneMaterial()} rotation={[0, 0, (k * Math.PI * 2) / 3]} />
        ))}
      </group>
      <group ref={drops}>
        {[0, 1, 2, 3, 4, 5].map((k) => {
          const a = (k / 6) * Math.PI * 2;
          return (
            <mesh
              key={k}
              geometry={G.droplet}
              material={getGlowMaterial(color, 2.2)}
              position={[Math.cos(a) * 0.78, Math.sin(a * 2) * 0.25, Math.sin(a) * 0.78]}
            />
          );
        })}
      </group>
    </>
  );
};

const AbyssCrystal = ({ color }) => {
  const crystal = useRef(null);
  useSpin(crystal, 0.8);
  return (
    <>
      <mesh ref={crystal} geometry={G.crystal} material={getGlassMaterial(color, 1.8, 0.92)} position={[0, 0.15, 0]} />
      {[0, 1, 2].map((k) => {
        const a = (k / 3) * Math.PI * 2;
        return (
          <mesh
            key={k}
            geometry={G.shard}
            material={getStoneMaterial()}
            position={[Math.cos(a) * 0.36, -0.3, Math.sin(a) * 0.36]}
            rotation={[Math.sin(a) * 0.45, 0, -Math.cos(a) * 0.45]}
          />
        );
      })}
    </>
  );
};

const VolcanoHeart = ({ color }) => {
  const shell = useRef(null);
  const orbit = useRef(null);
  useSpin(shell, 0.4);
  useSpin(orbit, -1.1);
  // Trozos de roca que forman una costra con huecos por donde se ve la lava
  const chunks = useMemo(
    () =>
      Array.from({ length: 9 }, (_, k) => {
        const y = 1 - (2 * (k + 0.5)) / 9;
        const r = Math.sqrt(1 - y * y);
        const a = k * 2.4;
        return [Math.cos(a) * r * 0.34, y * 0.34, Math.sin(a) * r * 0.34];
      }),
    []
  );
  return (
    <>
      <mesh geometry={G.core} material={getGlowMaterial(color, 2.4)} />
      <group ref={shell}>
        {chunks.map((p, k) => (
          <mesh key={k} geometry={G.chunk} material={getStoneMaterial()} position={p} rotation={[k, k * 2, 0]} />
        ))}
      </group>
      <group ref={orbit}>
        {[0, 1, 2, 3].map((k) => {
          const a = (k / 4) * Math.PI * 2;
          return (
            <mesh
              key={k}
              geometry={G.fragment}
              material={getStoneMaterial()}
              position={[Math.cos(a) * 0.68, (k % 2 ? 0.18 : -0.12), Math.sin(a) * 0.68]}
            />
          );
        })}
      </group>
    </>
  );
};

const WindOrb = ({ color }) => {
  const ribbons = useRef(null);
  useSpin(ribbons, 2.2);
  return (
    <>
      <mesh geometry={G.orb} material={getGlassMaterial(color, 1.3)} />
      <group ref={ribbons}>
        {[0, 1, 2].map((k) => (
          <mesh key={k} geometry={G.ribbon} material={getGlowMaterial(color, 2)} rotation={[0, (k * Math.PI * 2) / 3, 0]} />
        ))}
      </group>
    </>
  );
};

const StarShard = ({ color }) => {
  const star = useRef(null);
  const halos = useRef(null);
  useSpin(star, 0.7);
  useFrame((state) => {
    if (!halos.current) return;
    const t = state.clock.elapsedTime;
    halos.current.children[0].rotation.set(1.2, t * 0.9, 0.3);
    halos.current.children[1].rotation.set(1.9, -t * 0.7, -0.4);
  });
  return (
    <>
      <mesh ref={star} geometry={G.star} material={getGlassMaterial(color, 2, 0.95)} />
      <group ref={halos}>
        <mesh geometry={G.halo} material={getGlowMaterial(color, 2.4)} />
        <mesh geometry={G.halo} material={getGlowMaterial("#ffffff", 1.6)} scale={0.85} />
      </group>
    </>
  );
};

const MODELS = { tide: TideCore, abyss: AbyssCrystal, volcano: VolcanoHeart, wind: WindOrb, star: StarShard };

export const PieceModel = ({ id, ref, ...props }) => {
  const Model = MODELS[id];
  return (
    <group ref={ref} {...props}>
      <Model color={PIECE_BY_ID[id].color} />
    </group>
  );
};

// --- Pedestal de roca con el glifo de la pieza
const PEDESTAL = (() => {
  const base = new CylinderGeometry(0.62, 0.8, 0.9, 7);
  base.translate(0, 0.45, 0);
  const top = new CylinderGeometry(0.7, 0.66, 0.18, 7);
  top.translate(0, 0.99, 0);
  return mergeGeometries([base, top]);
})();
const PLAQUE = new PlaneGeometry(0.62, 0.62);

export const Pedestal = ({ glyph, color, ...props }) => (
  <group {...props}>
    <mesh geometry={PEDESTAL} material={getStoneMaterial()} />
    {[0, (Math.PI * 2) / 3, (-Math.PI * 2) / 3].map((a) => (
      <mesh
        key={a}
        geometry={PLAQUE}
        material={getGlyphMaterial(glyph, color, 1.8)}
        position={[Math.sin(a) * 0.72, 0.48, Math.cos(a) * 0.72]}
        rotation={[0, a, 0]}
      />
    ))}
  </group>
);

// --- Haz de luz vertical que señala la pieza desde lejos
const BEAM = new CylinderGeometry(0.35, 0.6, 26, 12, 1, true);
BEAM.translate(0, 13, 0);
export const Beam = ({ color, ...props }) => <mesh geometry={BEAM} material={getBeamMaterial(color)} {...props} />;
