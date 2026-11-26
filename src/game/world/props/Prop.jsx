import { memo, useMemo, useRef, useState } from "react";
import { useFrame } from "@react-three/fiber";
import { CuboidCollider, RigidBody, useRapier } from "@react-three/rapier";
import { Quaternion, Vector3 } from "three";
import Burst from "./Burst";
import { BULB_OFF, getGlowMaterial, getPropMeshes, GLOW_GEOMETRY, PROP_DEFS } from "./propModels";
import { MAP_HALF } from "../../config/cityLayout";
import { groups } from "../../config/collisionGroups";
import { gameRefs, getImpactVelocity } from "../../store/useGameStore";

const RESET_AFTER = 6;
const RESET_TIME = 0.7;
const FLICKER_TIME = 0.8;

const tmpVec = new Vector3();
const tmpQuat = new Quaternion();

const isCar = (other) => other.rigidBodyObject?.name === "car";

const carIsNear = (x, z, radius) => {
  const car = gameRefs.car;
  if (!car) return false;
  const p = car.translation();
  return Math.hypot(p.x - x, p.z - z) < radius;
};

// Objeto urbano: quieto (fixed) hasta que el coche lo golpea; entonces sale
// volando con física y, pasados unos segundos, vuelve solo a su sitio.
const Prop = ({ data }) => {
  const def = PROP_DEFS[data.type];
  const meshes = useMemo(() => getPropMeshes(data.type, data.tint), [data.type, data.tint]);
  const homeQuat = useMemo(() => new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), data.yaw), [data.yaw]);
  const body = useRef(null);
  const bulb = useRef(null);
  const glass = useRef(null);
  const glow = useRef(null);
  const st = useRef({ mode: "idle", timer: 0, t: 0, from: new Vector3(), fromQ: new Quaternion() });
  const [burst, setBurst] = useState(null);
  const { rapier } = useRapier();

  const handleHit = ({ other }) => {
    const s = st.current;
    const rb = body.current;
    if (!rb || s.mode !== "idle" || !isCar(other)) return;
    const v = getImpactVelocity();
    if (v.speed < def.minSpeed) return;

    const carPos = other.rigidBody.translation();
    let dx = data.x - carPos.x;
    let dz = data.z - carPos.z;
    const len = Math.hypot(dx, dz) || 1;
    dx /= len;
    dz /= len;
    const push = 1.5 + v.speed * 0.2;

    rb.setBodyType(rapier.RigidBodyType.Dynamic, true);
    rb.setLinvel(
      {
        x: v.x * def.carry + dx * push,
        y: def.lift + v.speed * def.liftScale,
        z: v.z * def.carry + dz * push,
      },
      true
    );
    // Los objetos altos (farola, parada) se vuelcan hacia donde los empuja el coche
    const dirX = v.speed > 0.1 ? v.x / v.speed : dx;
    const dirZ = v.speed > 0.1 ? v.z / v.speed : dz;
    const topple = def.topple ?? 0;
    rb.setAngvel(
      {
        x: dirZ * topple + (Math.random() - 0.5) * def.spin,
        y: (Math.random() - 0.5) * def.spin,
        z: -dirX * topple + (Math.random() - 0.5) * def.spin,
      },
      true
    );

    s.mode = "knocked";
    s.timer = 0;
    if (glow.current) glow.current.visible = false;
    if (glass.current) glass.current.visible = false;
    gameRefs.shake = Math.max(gameRefs.shake, def.shake);
    gameRefs.propHits += 1;
    if (def.burst) {
      setBurst({
        kind: def.burst.kind,
        origin: [data.x, data.y + def.burst.y, data.z],
        velocity: [v.x, 0, v.z],
        id: performance.now(),
      });
    }
  };

  useFrame((_, rawDelta) => {
    const s = st.current;
    const rb = body.current;
    if (s.mode === "idle" || !rb) return;
    const dt = Math.min(rawDelta, 0.1);
    s.timer += dt;

    if (s.mode === "knocked") {
      if (bulb.current) {
        bulb.current.material =
          s.timer < FLICKER_TIME && Math.random() > 0.45 ? meshes.find((m) => m.role === "bulb").material : BULB_OFF;
      }
      const p = rb.translation();
      const lost = p.y < -6 || Math.abs(p.x) > MAP_HALF + 6 || Math.abs(p.z) > MAP_HALF + 6;
      if (lost || (s.timer > RESET_AFTER && !carIsNear(data.x, data.z, 5))) {
        const r = rb.rotation();
        s.from.set(p.x, p.y, p.z);
        s.fromQ.set(r.x, r.y, r.z, r.w);
        rb.setBodyType(rapier.RigidBodyType.KinematicPositionBased, true);
        s.mode = "resetting";
        s.t = 0;
      }
      return;
    }

    // Vuelve a su sitio con un pequeño arco
    s.t = Math.min(1, s.t + dt / RESET_TIME);
    const e = 1 - Math.pow(1 - s.t, 3);
    tmpVec.set(data.x, data.y, data.z).lerp(s.from, 1 - e);
    tmpVec.y += Math.sin(Math.PI * e) * 0.8;
    rb.setNextKinematicTranslation(tmpVec);
    rb.setNextKinematicRotation(tmpQuat.copy(s.fromQ).slerp(homeQuat, e));
    if (s.t >= 1) {
      rb.setBodyType(rapier.RigidBodyType.Fixed, true);
      rb.setTranslation({ x: data.x, y: data.y, z: data.z }, true);
      rb.setRotation(homeQuat, true);
      if (bulb.current) bulb.current.material = meshes.find((m) => m.role === "bulb").material;
      if (glow.current) glow.current.visible = true;
      if (glass.current) glass.current.visible = true;
      s.mode = "idle";
      setBurst(null);
    }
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
