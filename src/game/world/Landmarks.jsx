import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { CylinderCollider, RigidBody } from "@react-three/rapier";
import { AdditiveBlending, ConeGeometry, CylinderGeometry, DoubleSide, MeshBasicMaterial, MeshStandardMaterial } from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { groups } from "../config/collisionGroups";
import { LIGHTHOUSE } from "../config/islandShape";
import { getNeonMaterial, neon } from "./materials";

const TOWER_HEIGHT = 12;
const BANDS = 5;

// Faro de la sección Contacto: torre a franjas, sala de la lámpara con un haz
// que gira y una antena parabólica.
const Lighthouse = () => {
  const beam = useRef(null);
  const geometry = useMemo(() => {
    const dark = [];
    const light = [];
    for (let i = 0; i < BANDS; i++) {
      const y0 = (i / BANDS) * TOWER_HEIGHT;
      const y1 = ((i + 1) / BANDS) * TOWER_HEIGHT;
      const r0 = 2 - (i / BANDS) * 0.8;
      const r1 = 2 - ((i + 1) / BANDS) * 0.8;
      const g = new CylinderGeometry(r1, r0, y1 - y0, 20);
      g.translate(0, (y0 + y1) / 2, 0);
      (i % 2 === 0 ? dark : light).push(g);
    }
    const beamGeometry = new ConeGeometry(3.2, 34, 24, 1, true);
    beamGeometry.rotateZ(Math.PI / 2);
    beamGeometry.translate(17, 0, 0);
    return { dark: mergeGeometries(dark), light: mergeGeometries(light), beam: beamGeometry };
  }, []);
  const materials = useMemo(
    () => ({
      dark: new MeshStandardMaterial({ color: "#1a1130", metalness: 0.6, roughness: 0.4 }),
      light: new MeshStandardMaterial({ color: "#e8e0ff", roughness: 0.5, emissive: neon("#3d9bff", 0.25) }),
      beam: new MeshBasicMaterial({
        color: neon("#9fd4ff", 1.2),
        transparent: true,
        opacity: 0.18,
        blending: AdditiveBlending,
        side: DoubleSide,
        forceSinglePass: true,
        depthWrite: false,
        toneMapped: false,
      }),
    }),
    []
  );

  useFrame((_, delta) => {
    if (beam.current) beam.current.rotation.y += Math.min(delta, 0.1) * 0.9;
  });

  return (
    <group position={[LIGHTHOUSE[0], 0, LIGHTHOUSE[1]]}>
      <RigidBody type="fixed" colliders={false}>
        <CylinderCollider args={[TOWER_HEIGHT / 2, 2]} position={[0, TOWER_HEIGHT / 2, 0]} collisionGroups={groups.building} />
      </RigidBody>
      <mesh position-y={0.3}>
        <cylinderGeometry args={[2.8, 3, 0.6, 24]} />
        <meshStandardMaterial color="#2a2142" roughness={0.8} />
      </mesh>
      <mesh geometry={geometry.dark} material={materials.dark} />
      <mesh geometry={geometry.light} material={materials.light} />
      {/* Balcón y sala de la lámpara */}
      <mesh position-y={TOWER_HEIGHT + 0.1} material={getNeonMaterial("#3d9bff", 2)}>
        <torusGeometry args={[1.6, 0.07, 6, 32]} />
      </mesh>
      <mesh position-y={TOWER_HEIGHT + 1}>
        <cylinderGeometry args={[1, 1, 1.8, 16, 1, true]} />
        <meshStandardMaterial
          color="#0a2a3a"
          transparent
          opacity={0.45}
          emissive="#3d9bff"
          emissiveIntensity={0.6}
          side={DoubleSide}
          forceSinglePass
          depthWrite={false}
        />
      </mesh>
      <mesh position-y={TOWER_HEIGHT + 1} material={getNeonMaterial("#d8ecff", 3.5)}>
        <sphereGeometry args={[0.45, 16, 12]} />
      </mesh>
      <mesh position-y={TOWER_HEIGHT + 2.3}>
        <coneGeometry args={[1.3, 0.9, 16]} />
        <meshStandardMaterial color="#1a1130" metalness={0.7} roughness={0.3} />
      </mesh>
      <group ref={beam} position-y={TOWER_HEIGHT + 1}>
        <mesh geometry={geometry.beam} material={materials.beam} />
        <mesh geometry={geometry.beam} material={materials.beam} rotation-y={Math.PI} />
      </group>
      {/* Antena parabólica */}
      <group position={[1.3, TOWER_HEIGHT - 2.5, 1.3]} rotation={[0.5, Math.PI / 4, 0]}>
        <mesh>
          <sphereGeometry args={[0.9, 16, 8, 0, Math.PI * 2, 0, Math.PI / 3]} />
          <meshStandardMaterial color="#d8d0e8" metalness={0.6} roughness={0.3} side={DoubleSide} />
        </mesh>
        <mesh position-y={0.55} material={getNeonMaterial("#ff2bd6", 2.5)}>
          <sphereGeometry args={[0.1, 8, 6]} />
        </mesh>
      </group>
    </group>
  );
};

const Landmarks = () => <Lighthouse />;

export default Landmarks;
