import { memo, useMemo, useRef, useState } from "react";
import { CuboidCollider, RigidBody } from "@react-three/rapier";
import Burst from "./Burst";
import { BULB_OFF, getGlowMaterial, getPropMeshes, GLOW_GEOMETRY, PROP_DEFS } from "./propModels";
import { useKnockable } from "./useKnockable";
import { groups } from "../../config/collisionGroups";

const FLICKER_TIME = 0.8;
// Fuera del componente: solo se llaman desde los callbacks del golpe y del frame
const burstId = () => performance.now();
const flickerOn = (timer) => timer < FLICKER_TIME && Math.random() > 0.45;

// Objeto urbano: quieto (fixed) hasta que el coche lo golpea; entonces sale
// volando con física y, pasados unos segundos, vuelve solo a su sitio.
const Prop = ({ data }) => {
  const def = PROP_DEFS[data.type];
  const meshes = useMemo(() => getPropMeshes(data.type, data.tint), [data.type, data.tint]);
  const bulbMaterial = useMemo(() => meshes.find((m) => m.role === "bulb")?.material, [meshes]);
  const bulb = useRef(null);
  const glass = useRef(null);
  const glow = useRef(null);
  const [burst, setBurst] = useState(null);

  const { body, handleHit } = useKnockable(data, def, {
    onKnock: (v) => {
      if (glow.current) glow.current.visible = false;
      if (glass.current) glass.current.visible = false;
      if (def.burst) {
        setBurst({
          kind: def.burst.kind,
          origin: [data.x, data.y + def.burst.y, data.z],
          velocity: [v.x, 0, v.z],
          id: burstId(),
        });
      }
    },
    onFrame: (timer) => {
      if (bulb.current) bulb.current.material = flickerOn(timer) ? bulbMaterial : BULB_OFF;
    },
    onReset: () => {
      if (bulb.current) bulb.current.material = bulbMaterial;
      if (glow.current) glow.current.visible = true;
      if (glass.current) glass.current.visible = true;
      setBurst(null);
    },
  });

  const refFor = (role) => (role === "bulb" ? bulb : role === "glass" ? glass : undefined);

  return (
    <>
      <RigidBody
        ref={body}
        type="fixed"
        colliders={false}
        position={[data.x, data.y, data.z]}
        rotation={[0, data.yaw, 0]}
      >
        <CuboidCollider
          args={def.collider.half}
          position={[0, def.collider.y, 0]}
          density={def.density}
          friction={0.6}
          restitution={0.2}
          collisionGroups={groups.prop}
        />
        <CuboidCollider
          sensor
          args={def.sensor.half}
          position={[0, def.sensor.y, 0]}
          collisionGroups={groups.sensor}
          onIntersectionEnter={handleHit}
        />
        {meshes.map((m) => (
          <mesh key={m.key} ref={refFor(m.role)} geometry={m.geometry} material={m.material} />
        ))}
      </RigidBody>

      {def.glow && (
        <mesh
          ref={glow}
          geometry={GLOW_GEOMETRY}
          material={getGlowMaterial(data.tint)}
          position={[data.x + Math.sin(data.yaw) * 1.3, data.y + 0.02, data.z + Math.cos(data.yaw) * 1.3]}
          rotation-x={-Math.PI / 2}
        />
      )}
      {burst && <Burst key={burst.id} kind={burst.kind} origin={burst.origin} velocity={burst.velocity} />}
    </>
  );
};

export default memo(Prop);
