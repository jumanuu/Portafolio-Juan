import { memo, useMemo, useRef } from "react";
import { CuboidCollider, RigidBody } from "@react-three/rapier";
import { BoxGeometry, Color, EdgesGeometry, MeshBasicMaterial, MeshStandardMaterial, PlaneGeometry } from "three";
import { useKnockable } from "./props/useKnockable";
import { city } from "../config/cityLayout";
import { groups } from "../config/collisionGroups";
import { getBillboardColor, getBillboardTexture } from "./billboardTextures";
import { getEdgeMaterial, getNeonMaterial } from "./materials";

const POST_MATERIAL = new MeshStandardMaterial({ color: "#1a1130", metalness: 0.8, roughness: 0.35 });
const POST_GEOMETRY = new BoxGeometry(0.22, 1, 0.22);
const PANEL_OFF = new MeshBasicMaterial({ color: "#2a2238" });
// Barra de focos sobre el cartel y tiras neón a los lados
const LAMP_GEOMETRY = new BoxGeometry(0.34, 0.16, 0.26);
const LAMP_ARM_GEOMETRY = new BoxGeometry(0.06, 0.06, 0.5);
const STRIP_GEOMETRY = new BoxGeometry(0.08, 1, 0.08);
const LAMP_LIGHT = getNeonMaterial("#fff3d6", 1.6);
const LAMP_COUNT = 3;

// Golpe y vuelco: como una farola, pero más pesado
const BILLBOARD_DEF = {
  minSpeed: 3,
  carry: 0.35,
  lift: 1.5,
  liftScale: 0.04,
  topple: 3.5,
  spin: 1,
  density: 0.6,
  shake: 0.45,
};

// Fuera del componente: solo se llama desde el callback del frame
const flickerOn = (timer) => timer < 0.6 && Math.random() > 0.5;

const panelMaterials = new Map();
const getPanelMaterial = (design) => {
  if (!panelMaterials.has(design)) {
    // Color > 1 para que el bloom haga brillar el cartel
    panelMaterials.set(
      design,
      new MeshBasicMaterial({ map: getBillboardTexture(design), color: new Color(1.25, 1.25, 1.25), toneMapped: false })
    );
  }
  return panelMaterials.get(design);
};

// Cartel vertical sobre dos postes, mirando a la cámara. El coche lo tumba y
// a los pocos segundos vuelve solo a su sitio.
const Billboard = ({ data }) => {
  const { w, h, lift } = data;
  const geometry = useMemo(() => {
    const panel = new PlaneGeometry(w, h);
    const back = new BoxGeometry(w + 0.2, h + 0.2, 0.18);
    return { panel, back, edges: new EdgesGeometry(back), lens: new PlaneGeometry(0.28, 0.2) };
  }, [w, h]);
  const panel = useRef(null);
  const edges = useRef(null);
  const color = getBillboardColor(data.design);
  const strip = getNeonMaterial(color, 1.4);
  const panelMaterial = getPanelMaterial(data.design);
  const panelY = lift + h / 2;
  const height = lift + h + 0.1;

  const lights = useRef(null);

  const { body, handleHit } = useKnockable(data, BILLBOARD_DEF, {
    // Al caer el cartel parpadea y se apaga; al volver se enciende
    onFrame: (timer) => {
      const on = flickerOn(timer);
      if (panel.current) panel.current.material = on ? panelMaterial : PANEL_OFF;
      if (edges.current) edges.current.visible = on;
      if (lights.current) lights.current.visible = on;
    },
    onReset: () => {
      if (panel.current) panel.current.material = panelMaterial;
      if (edges.current) edges.current.visible = true;
      if (lights.current) lights.current.visible = true;
    },
  });

  return (
    <RigidBody
      ref={body}
      type="fixed"
      colliders={false}
      position={[data.x, 0, data.z]}
      rotation={[0, data.yaw, 0]}
    >
      <CuboidCollider
        args={[w / 2, height / 2, 0.2]}
        position={[0, height / 2, -0.08]}
        density={BILLBOARD_DEF.density}
        friction={0.6}
        restitution={0.15}
        collisionGroups={groups.prop}
      />
      <CuboidCollider
        sensor
        args={[w / 2 + 0.4, lift / 2 + 0.3, 0.7]}
        position={[0, lift / 2, 0]}
        collisionGroups={groups.sensor}
        onIntersectionEnter={handleHit}
      />
      {[-1, 1].map((side) => (
        <mesh
          key={side}
          geometry={POST_GEOMETRY}
          material={POST_MATERIAL}
          position={[side * (w / 2 - 0.3), (lift + 0.4) / 2, -0.1]}
          scale={[1, lift + 0.4, 1]}
        />
      ))}
      <mesh geometry={geometry.back} material={POST_MATERIAL} position={[0, panelY, -0.12]} />
      <lineSegments
        ref={edges}
        geometry={geometry.edges}
        material={getEdgeMaterial(color, 2.4)}
        position={[0, panelY, -0.12]}
      />
      <mesh ref={panel} geometry={geometry.panel} material={panelMaterial} position={[0, panelY, 0]} />
      <group ref={lights}>
        {[-1, 1].map((side) => (
          <mesh
            key={side}
            geometry={STRIP_GEOMETRY}
            material={strip}
            position={[side * (w / 2 + 0.16), panelY, 0.02]}
            scale={[1, h + 0.1, 1]}
          />
        ))}
        {Array.from({ length: LAMP_COUNT }, (_, i) => {
          const x = (i - (LAMP_COUNT - 1) / 2) * (w / LAMP_COUNT);
          return (
            <group key={i} position={[x, lift + h + 0.18, 0.3]} rotation-x={0.6}>
              <mesh geometry={LAMP_ARM_GEOMETRY} material={POST_MATERIAL} position={[0, 0, -0.22]} />
              <mesh geometry={LAMP_GEOMETRY} material={POST_MATERIAL} />
              <mesh geometry={geometry.lens} material={LAMP_LIGHT} position={[0, -0.085, 0]} rotation-x={Math.PI / 2} />
            </group>
          );
        })}
      </group>
    </RigidBody>
  );
};

const MemoBillboard = memo(Billboard);

const Billboards = () => city.billboards.map((b) => <MemoBillboard key={b.id} data={b} />);

export default Billboards;
