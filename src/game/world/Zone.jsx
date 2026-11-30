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

const GEAR_TEETH = Array.from({ length: 8 }, (_, i) => (i / 8) * Math.PI * 2);

// Figura del holograma según la sección
const ZoneIcon = ({ icon, material }) => {
  switch (icon) {
    case "inicio":
      return (
        <mesh material={material}>
          <octahedronGeometry args={[0.95, 0]} />
        </mesh>
      );
    case "gear":
      return (
        <group rotation-x={Math.PI / 2}>
          <mesh material={material}>
            <torusGeometry args={[0.62, 0.2, 8, 24]} />
          </mesh>
          {GEAR_TEETH.map((a) => (
            <mesh key={a} material={material} position={[Math.cos(a) * 0.9, Math.sin(a) * 0.9, 0]} rotation-z={a}>
              <boxGeometry args={[0.32, 0.26, 0.3]} />
            </mesh>
          ))}
        </group>
      );
    case "skills":
      return (
        <group>
          {[-0.55, 0, 0.55].map((y, i) => (
            <mesh key={y} material={material} position={[0, y, 0]} rotation-y={i * 0.35}>
              <boxGeometry args={[1.5 - i * 0.25, 0.28, 1.0 - i * 0.15]} />
            </mesh>
          ))}
        </group>
      );
    case "cart":
      return (
        <group position-y={-0.2}>
          <mesh material={material} position={[0, 0.25, 0]}>
            <boxGeometry args={[1.4, 0.7, 0.9]} />
          </mesh>
          <mesh material={material} position={[-0.85, 0.75, 0]} rotation-z={0.5}>
            <boxGeometry args={[0.12, 0.8, 0.12]} />
          </mesh>
          {[-0.45, 0.45].map((x) => (
            <mesh key={x} material={material} position={[x, -0.35, 0.46]}>
              <torusGeometry args={[0.16, 0.06, 6, 16]} />
            </mesh>
          ))}
        </group>
      );
    case "education":
      return (
        <group>
          <mesh material={material} position-y={0.25} rotation-y={Math.PI / 4}>
            <boxGeometry args={[1.6, 0.1, 1.6]} />
          </mesh>
          <mesh material={material} position-y={-0.05}>
            <cylinderGeometry args={[0.55, 0.6, 0.55, 16]} />
          </mesh>
          <mesh material={material} position={[0.75, -0.05, 0]}>
            <boxGeometry args={[0.06, 0.6, 0.06]} />
          </mesh>
        </group>
      );
    default:
      // Sobre de correo
      return (
        <group>
          <mesh material={material}>
            <boxGeometry args={[1.6, 1.05, 0.14]} />
          </mesh>
          {[-1, 1].map((side) => (
            <mesh key={side} position={[side * 0.4, 0.2, 0.09]} rotation-z={side * 0.6}>
              <boxGeometry args={[1, 0.08, 0.04]} />
              <meshBasicMaterial color="#0b0710" />
            </mesh>
          ))}
        </group>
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
