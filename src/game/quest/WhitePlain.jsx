import { useMemo } from "react";
import { CuboidCollider, RigidBody } from "@react-three/rapier";
import { CanvasTexture, CircleGeometry, MeshBasicMaterial, RepeatWrapping, SRGBColorSpace } from "three";
import { groups } from "../config/collisionGroups";
import { ARCH_INNER, PIECE_IDS, PLAIN_CENTER, PLAIN_PORTAL, PLAIN_PORTAL_YAW, PLAIN_RADIUS } from "../config/quest";
import { setWorldUV } from "../world/groundTextures";
import { PortalArch } from "./Portal";
import { crossReturnPortal } from "./questLogic";

// Planicie blanca al otro lado del portal (por ahora vacía). Una rejilla muy
// suave deja ver que el coche se mueve. Tiene un portal encendido para volver.

const createGridTexture = () => {
  const size = 128;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const g = canvas.getContext("2d");
  g.fillStyle = "#f4f3f8";
  g.fillRect(0, 0, size, size);
  g.strokeStyle = "#e2e0ea";
  g.lineWidth = 2;
  g.strokeRect(0, 0, size, size);
  const texture = new CanvasTexture(canvas);
  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;
  texture.colorSpace = SRGBColorSpace;
  return texture;
};

const FLOOR = setWorldUV(
  (() => {
    const g = new CircleGeometry(PLAIN_RADIUS, 96);
    g.rotateX(-Math.PI / 2);
    g.translate(PLAIN_CENTER[0], 0, PLAIN_CENTER[1]);
    return g;
  })(),
  6
);

const WhitePlain = () => {
  // Sin luces: blanco plano por debajo del umbral del bloom
  const material = useMemo(() => new MeshBasicMaterial({ map: createGridTexture() }), []);
  return (
    <>
      <mesh geometry={FLOOR} material={material} />
      <group position={[PLAIN_PORTAL[0], 0, PLAIN_PORTAL[1]]} rotation={[0, PLAIN_PORTAL_YAW, 0]}>
        <PortalArch portal="on" ringsDone={5} pieces={PIECE_IDS} />
        <RigidBody type="fixed" colliders={false}>
          <CuboidCollider
            sensor
            args={[ARCH_INNER - 0.9, 1.3, 0.25]}
            position={[0, 1.3, 0]}
            collisionGroups={groups.sensor}
            onIntersectionEnter={({ other }) => crossReturnPortal(other)}
          />
        </RigidBody>
      </group>
    </>
  );
};

export default WhitePlain;
