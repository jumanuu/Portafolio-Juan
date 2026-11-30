import { CapsuleGeometry, ConeGeometry, MeshStandardMaterial, OctahedronGeometry, SphereGeometry } from "three";
import { getNeonMaterial, neon } from "./materials";

// Animal alienígena de cuatro patas: cuerpo ovalado, ojos sobre tallos,
// antenas con punta neón y cola. Usa los mismos refs que el alien
// (legL/legR = patas delanteras, armL/armR = traseras) para que Alien.jsx
// lo anime igual.
const geo = {
  body: new SphereGeometry(0.4, 18, 12),
  head: new SphereGeometry(0.27, 16, 12),
  stalk: new CapsuleGeometry(0.03, 0.22, 2, 4),
  eye: new SphereGeometry(0.09, 10, 8),
  antenna: new CapsuleGeometry(0.018, 0.3, 2, 4),
  tip: new SphereGeometry(0.06, 8, 6),
  leg: new CapsuleGeometry(0.07, 0.22, 2, 6),
  tail: new ConeGeometry(0.09, 0.5, 6),
  spot: new SphereGeometry(0.08, 8, 6),
  star: new OctahedronGeometry(0.09),
};

const skins = new Map();
const getSkin = (hex) => {
  if (!skins.has(hex)) {
    skins.set(hex, new MeshStandardMaterial({ color: hex, roughness: 0.5, metalness: 0.05, emissive: neon(hex, 0.2) }));
  }
  return skins.get(hex);
};

const EYE = new MeshStandardMaterial({ color: "#020104", roughness: 0.08, metalness: 0.7 });
const STAR_ANGLES = [0, (Math.PI * 2) / 3, (Math.PI * 4) / 3];
const LEGS = [
  { key: "fl", x: 0.2, z: 0.24, ref: "legLRef" },
  { key: "fr", x: -0.2, z: 0.24, ref: "legRRef" },
  { key: "bl", x: 0.2, z: -0.24, ref: "armLRef" },
  { key: "br", x: -0.2, z: -0.24, ref: "armRRef" },
];

const CritterModel = ({ data, starsRef, ...refs }) => {
  const skin = getSkin(data.skin);
  const tip = getNeonMaterial(data.tip, 2.6);
  return (
    <group scale={data.scale}>
      <mesh geometry={geo.body} material={skin} position={[0, 0.5, 0]} scale={[0.9, 0.7, 1.25]} />
      {[
        [0.16, 0.72, 0.05],
        [-0.12, 0.74, -0.18],
        [0.05, 0.78, -0.32],
      ].map((p) => (
        <mesh key={p.join()} geometry={geo.spot} material={tip} position={p} scale={[1, 0.4, 1]} />
      ))}
      <mesh geometry={geo.head} material={skin} position={[0, 0.7, 0.5]} scale={[1, 0.85, 1]} />
      {[0.11, -0.11].map((x) => (
        <group key={x} position={[x, 0.86, 0.58]} rotation={[0.35, 0, x > 0 ? -0.3 : 0.3]}>
          <mesh geometry={geo.stalk} material={skin} position={[0, 0.12, 0]} />
          <mesh geometry={geo.eye} material={EYE} position={[0, 0.27, 0]} />
        </group>
      ))}
      {[0.08, -0.08].map((x) => (
        <group key={x} position={[x, 0.88, 0.4]} rotation={[-0.5, 0, x > 0 ? -0.5 : 0.5]}>
          <mesh geometry={geo.antenna} material={skin} position={[0, 0.17, 0]} />
          <mesh geometry={geo.tip} material={tip} position={[0, 0.36, 0]} />
        </group>
      ))}
      <mesh geometry={geo.tail} material={skin} position={[0, 0.6, -0.6]} rotation={[-2, 0, 0]} />
      <mesh geometry={geo.tip} material={tip} position={[0, 0.75, -0.8]} />
      {LEGS.map((leg) => (
        <group key={leg.key} ref={refs[leg.ref]} position={[leg.x, 0.34, leg.z]}>
          <mesh geometry={geo.leg} material={skin} position={[0, -0.16, 0]} />
        </group>
      ))}
      <group ref={starsRef} position={[0, 1.25, 0.2]} visible={false}>
        {STAR_ANGLES.map((a) => (
          <mesh
            key={a}
            geometry={geo.star}
            material={getNeonMaterial("#ffe14d", 3)}
            position={[Math.cos(a) * 0.34, 0, Math.sin(a) * 0.34]}
          />
        ))}
      </group>
    </group>
  );
};

export default CritterModel;
