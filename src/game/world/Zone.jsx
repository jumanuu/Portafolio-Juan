import { memo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { Billboard, Float, Text } from "@react-three/drei";
import { CuboidCollider, RigidBody } from "@react-three/rapier";
import { AdditiveBlending, DoubleSide } from "three";
import { useLanguage } from "../../context/LanguageContext";
import { translations } from "../../data/translations";
import { groups } from "../config/collisionGroups";
import { getZoneKicker, getZoneTitle, ZONE_RADIUS, zones } from "../config/zones";
import { useGameStore } from "../store/useGameStore";
import { orbitronFont } from "../config/fonts";
import { getGlowTexture, getNeonMaterial } from "./materials";


const isCar = (other) => other.rigidBodyObject?.name === "car";

// Figura del holograma según la zona
const ZoneIcon = ({ icon, material }) => {
  switch (icon) {
    case "about":
      return (
        <mesh material={material}>
          <icosahedronGeometry args={[0.9, 0]} />
        </mesh>
      );
    case "experience":
      return (
        <mesh material={material}>
          <torusKnotGeometry args={[0.6, 0.18, 64, 8]} />
        </mesh>
      );
    case "frontend":
      return (
        <mesh material={material}>
          <boxGeometry args={[1.2, 1.2, 1.2]} />
        </mesh>
      );
    case "video":
      return (
        <mesh material={material} rotation={[0, 0, -Math.PI / 2]}>
          <coneGeometry args={[0.8, 1.3, 3]} />
        </mesh>
      );
    case "graphics":
      return (
        <mesh material={material}>
          <octahedronGeometry args={[0.95, 0]} />
        </mesh>
      );
    case "uxui":
      return (
        <mesh material={material}>
          <dodecahedronGeometry args={[0.85, 0]} />
        </mesh>
      );
    default:
      return (
        <mesh material={material}>
          <torusGeometry args={[0.7, 0.2, 10, 32]} />
        </mesh>
      );
  }
};

const Zone = ({ zone, index }) => {
  const { language } = useLanguage();
  const t = translations[language];
  const enterZone = useGameStore((s) => s.enterZone);
  const exitZone = useGameStore((s) => s.exitZone);
  const isActive = useGameStore((s) => s.activeZone === zone.id);
  const pulse = useRef(null);
  const icon = useRef(null);
  const [x, z] = zone.position;
  const neonMaterial = getNeonMaterial(zone.color, 2.4);

  useFrame((state, delta) => {
    const time = state.clock.elapsedTime;
    if (pulse.current) {
      const p = (time * 0.6 + index * 0.13) % 1;
      pulse.current.scale.setScalar(0.25 + p * 0.75);
      pulse.current.material.opacity = (1 - p) * (isActive ? 0.9 : 0.5);
    }
    if (icon.current) {
      icon.current.rotation.y += delta * (isActive ? 2.2 : 0.8);
      icon.current.rotation.x = Math.sin(time * 0.7) * 0.3;
    }
  });

  return (
    <>
      <RigidBody type="fixed" colliders={false} position={[x, 0, z]}>
        <CuboidCollider
          sensor
          args={[ZONE_RADIUS, 2, ZONE_RADIUS]}
          position={[0, 2, 0]}
          collisionGroups={groups.sensor}
          onIntersectionEnter={({ other }) => isCar(other) && enterZone(zone.id)}
          onIntersectionExit={({ other }) => isCar(other) && exitZone(zone.id)}
        />
      </RigidBody>

      <group position={[x, 0, z]}>
        {/* Plataforma */}
        <mesh rotation-x={-Math.PI / 2} position-y={0.12}>
          <circleGeometry args={[ZONE_RADIUS + 1.5, 48]} />
          <meshBasicMaterial
            color={zone.color}
            alphaMap={getGlowTexture()}
            transparent
            opacity={isActive ? 0.45 : 0.22}
            depthWrite={false}
          />
        </mesh>
        <mesh rotation-x={-Math.PI / 2} position-y={0.14} material={neonMaterial}>
          <ringGeometry args={[ZONE_RADIUS - 0.25, ZONE_RADIUS, 64]} />
        </mesh>
        <mesh ref={pulse} rotation-x={-Math.PI / 2} position-y={0.15}>
          <ringGeometry args={[ZONE_RADIUS - 0.4, ZONE_RADIUS - 0.15, 64]} />
          <meshBasicMaterial color={zone.color} transparent opacity={0.5} depthWrite={false} toneMapped={false} />
        </mesh>

        {/* Proyector y cono de luz */}
        <mesh position={[0, 0.2, 0]}>
          <cylinderGeometry args={[1.1, 1.4, 0.4, 6]} />
          <meshStandardMaterial color="#140d24" metalness={0.6} roughness={0.4} />
        </mesh>
        <mesh position={[0, 0.42, 0]} rotation-x={-Math.PI / 2} material={neonMaterial}>
          <ringGeometry args={[0.7, 0.9, 6]} />
        </mesh>
        <mesh position={[0, 3, 0]}>
          <cylinderGeometry args={[2.1, 0.8, 5.2, 24, 1, true]} />
          <meshBasicMaterial
            color={zone.color}
            transparent
            opacity={isActive ? 0.2 : 0.1}
            side={DoubleSide}
            forceSinglePass
            depthWrite={false}
            blending={AdditiveBlending}
            toneMapped={false}
          />
        </mesh>

        <group ref={icon} position={[0, 3.2, 0]}>
          <ZoneIcon icon={zone.icon} material={getNeonMaterial(zone.color, 1.6)} />
        </group>

        <Billboard position={[0, 6.8, 0]}>
          <Float speed={2} rotationIntensity={0} floatIntensity={0.6}>
            <Text
              font={orbitronFont}
              fontSize={0.4}
              color="#cfc7ff"
              anchorX="center"
              anchorY="bottom"
              position={[0, 0.85, 0]}
              letterSpacing={0.2}
            >
              {getZoneKicker(zone, index, t).toUpperCase()}
            </Text>
            <Text
              font={orbitronFont}
              fontSize={1}
              color={zone.color}
              anchorX="center"
              anchorY="middle"
              maxWidth={14}
              textAlign="center"
              outlineWidth={0.04}
              outlineColor="#0b0710"
              letterSpacing={0.05}
            >
              {getZoneTitle(zone.id, t)}
            </Text>
          </Float>
        </Billboard>
      </group>
    </>
  );
};

const MemoZone = memo(Zone);

export const Zones = () =>
  zones.map((zone, index) => <MemoZone key={zone.id} zone={zone} index={index} />);

export default MemoZone;
