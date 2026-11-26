import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { Billboard, Float, Text } from "@react-three/drei";
import { Shape } from "three";
import { useLanguage } from "../../context/LanguageContext";
import { translations } from "../../data/translations";
import { orbitronFont } from "../config/fonts";
import { getZoneTitle, HUB, signposts } from "../config/zones";
import { getGlowTexture, getNeonMaterial } from "./materials";

const SIGN_DISTANCE = 6.5;

// Doble flecha (chevrons) apuntando hacia +Z
const useChevronShape = () =>
  useMemo(() => {
    const shape = new Shape();
    shape.moveTo(-0.9, -0.5);
    shape.lineTo(0, 0.4);
    shape.lineTo(0.9, -0.5);
    shape.lineTo(0.9, 0);
    shape.lineTo(0, 0.9);
    shape.lineTo(-0.9, 0);
    shape.closePath();
    return shape;
  }, []);

const Signpost = ({ sign, label, shape, index }) => {
  const arrows = useRef(null);
  const [tx, tz] = sign.target;
  const len = Math.hypot(tx, tz) || 1;
  const dirX = tx / len;
  const dirZ = tz / len;
  const yaw = Math.atan2(dirX, dirZ);

  useFrame((state) => {
    if (!arrows.current) return;
    const t = state.clock.elapsedTime * 2 + index;
    arrows.current.children.forEach((child, i) => {
      child.material.opacity = 0.35 + 0.65 * Math.max(0, Math.sin(t - i * 0.9));
    });
  });

  return (
    <group position={[dirX * SIGN_DISTANCE, 0, dirZ * SIGN_DISTANCE]} rotation={[0, yaw, 0]}>
      <group ref={arrows}>
        {[0, 1.3].map((offset) => (
          <mesh key={offset} rotation-x={-Math.PI / 2} position={[0, 0.06, offset]}>
            <shapeGeometry args={[shape]} />
            <meshBasicMaterial color={sign.color} transparent opacity={0.8} toneMapped={false} depthWrite={false} />
          </mesh>
        ))}
      </group>
      {sign.label && (
        <Billboard position={[0, 1.6, 0.6]}>
          <Text
            font={orbitronFont}
            fontSize={0.5}
            color={sign.color}
            anchorX="center"
            anchorY="middle"
            outlineWidth={0.03}
            outlineColor="#0b0710"
          >
            {label}
          </Text>
        </Billboard>
      )}
    </group>
  );
};

const Hub = () => {
  const { language } = useLanguage();
  const t = translations[language];
  const shape = useChevronShape();
  const [x, z] = HUB.position;

  return (
    <group position={[x, 0, z]}>
      <mesh rotation-x={-Math.PI / 2} position-y={0.02}>
        <circleGeometry args={[4.5, 48]} />
        <meshBasicMaterial color="#b88cff" alphaMap={getGlowTexture()} transparent opacity={0.3} depthWrite={false} />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} position-y={0.04} material={getNeonMaterial("#ffffff", 1.6)}>
        <ringGeometry args={[3.3, 3.45, 64]} />
      </mesh>

      <Billboard position={[0, 4.2, 0]}>
        <Float speed={1.5} rotationIntensity={0} floatIntensity={0.5}>
          <Text
            font={orbitronFont}
            fontSize={1}
            color="#f1eaff"
            anchorX="center"
            anchorY="bottom"
            maxWidth={24}
            textAlign="center"
            outlineWidth={0.05}
            outlineColor="#8e4bd0"
            letterSpacing={0.04}
          >
            {t.header.name.toUpperCase()}
          </Text>
          <Text
            font={orbitronFont}
            fontSize={0.5}
            color="#00f0ff"
            anchorX="center"
            anchorY="top"
            position={[0, -0.3, 0]}
            maxWidth={24}
            textAlign="center"
            letterSpacing={0.08}
          >
            {t.header.role}
          </Text>
        </Float>
      </Billboard>

      {signposts.map((sign, i) => (
        <Signpost key={sign.id} sign={sign} label={getZoneTitle(sign.id, t)} shape={shape} index={i} />
      ))}
    </group>
  );
};

export default Hub;
