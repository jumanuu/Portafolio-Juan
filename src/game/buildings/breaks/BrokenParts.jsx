import { memo, useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import {
  BallCollider,
  ConvexHullCollider,
  CuboidCollider,
  CylinderCollider,
  InstancedRigidBodies,
  RigidBody,
  useRapier,
} from "@react-three/rapier";
import { EdgesGeometry, Quaternion, Vector3 } from "three";
import { PHYSICS_BREAKS } from "./physicsBreaks";
import { groups } from "../../config/collisionGroups";
import { resolveMaterial } from "../buildingMaterials";
import { getEdgeMaterial } from "../../world/materials";
import { clamp01, easeInOut, REBUILD_AFTER, REBUILD_TIME } from "../timing";

// Piezas que llevan contorno neón al romperse (como el edificio intacto)
const EDGE_MATERIALS = new Set(["body", "dark", "metal", "glass", "crystal"]);

const tmpVec = new Vector3();
const tmpQuat = new Quaternion();

const PartCollider = ({ part }) => {
  const common = {
    density: part.density,
    friction: 0.7,
    restitution: part.role === "core" ? 0.6 : 0.15,
    collisionGroups: part.group === "piece" ? groups.piece : groups.debris,
  };
  const { type, args } = part.collider;
  if (type === "cuboid") return <CuboidCollider args={args} {...common} />;
  if (type === "cylinder") return <CylinderCollider args={args} {...common} />;
  if (type === "ball") return <BallCollider args={args} {...common} />;
  return <ConvexHullCollider args={args} {...common} />;
};

// Una pieza con su cuerpo físico. Registra su cuerpo en `bodiesRef` desde un
// efecto (refs estables) y, al ser memo, no se vuelve a renderizar con el padre.
const PartBody = ({ part, index, position, type, spec, bodiesRef }) => {
  const body = useRef(null);
  const edges = useMemo(() => (EDGE_MATERIALS.has(part.material) ? new EdgesGeometry(part.geometry, 30) : null), [part]);

  useEffect(() => () => edges?.dispose(), [edges]);
  useEffect(() => {
    const list = bodiesRef.current;
    list[index] = body.current;
    return () => {
      list[index] = null;
    };
  }, [bodiesRef, index]);

  return (
    <RigidBody ref={body} type={type} colliders={false} position={position} quaternion={part.quaternion}>
      <PartCollider part={part} />
      <mesh geometry={part.geometry} material={resolveMaterial(part.material, spec)} />
      {edges && <lineSegments geometry={edges} material={getEdgeMaterial(spec.edge)} />}
      {part.extras.map((e, k) => (
        <mesh key={k} geometry={e.geometry} material={resolveMaterial(e.material, spec)} />
      ))}
    </RigidBody>
  );
};

const MemoPartBody = memo(PartBody);

// Piezas sueltas de un edificio roto: las mueve el controlador de ruptura y,
// pasado REBUILD_AFTER, vuelven a su sitio de abajo arriba.
const BrokenParts = ({ spec, model, style, impact, onRebuilt, canRebuild }) => {
  const { rapier } = useRapier();
  const controller = PHYSICS_BREAKS[style] ?? PHYSICS_BREAKS.shatter;
  const { parts } = model;
  const bodies = useRef([]);
  const instanced = useRef(null);
  const st = useRef({ started: false, rebuilding: false, done: false, t0: 0, t: 0, from: [], ctx: null });

  const homes = useMemo(
    () =>
      parts.map((p) => ({
        pos: new Vector3(spec.x + p.position[0], p.position[1], spec.z + p.position[2]),
        quat: new Quaternion(...p.quaternion),
        array: [spec.x + p.position[0], p.position[1], spec.z + p.position[2]],
      })),
    [parts, spec.x, spec.z]
  );
  const instances = useMemo(
    () => (model.uniform ? homes.map((h, i) => ({ key: i, position: h.array, rotation: [0, 0, 0] })) : null),
    [model.uniform, homes]
  );
  const colliderNodes = useMemo(
    () => (model.uniform ? [<PartCollider key="collider" part={parts[0]} />] : null),
    [model.uniform, parts]
  );

  useFrame((frame, rawDelta) => {
    const s = st.current;
    const list = model.uniform ? instanced.current : bodies.current;
    if (s.done || !list || list.length < parts.length || list.some((b) => !b)) return;
    const dt = Math.min(rawDelta, 0.05);
    const now = frame.clock.elapsedTime;

    if (!s.started) {
      const speed = impact.speed || 1;
      s.ctx = {
        bodies: list,
        parts,
        homes,
        rapier,
        spec,
        speed: impact.speed,
        dir: { x: impact.x / speed, z: impact.z / speed },
        origin: { x: spec.x, z: spec.z },
        params: model.breakParams,
      };
      controller.start(s.ctx, s);
      s.started = true;
      s.t0 = now;
      return;
    }

    if (!s.rebuilding) {
      controller.update?.(s.ctx, s, dt);
      if (canRebuild ? canRebuild(now - s.t0) : now - s.t0 > REBUILD_AFTER) {
        s.from = list.map((rb) => {
          const p = rb.translation();
          const r = rb.rotation();
          rb.setBodyType(rapier.RigidBodyType.KinematicPositionBased, true);
          return { pos: new Vector3(p.x, p.y, p.z), quat: new Quaternion(r.x, r.y, r.z, r.w) };
        });
        s.rebuilding = true;
        s.t = 0;
      }
      return;
    }

    s.t = Math.min(1, s.t + dt / REBUILD_TIME);
    list.forEach((rb, i) => {
      const e = easeInOut(clamp01((s.t - parts[i].level * 0.35) / 0.65));
      const from = s.from[i];
      tmpVec.lerpVectors(from.pos, homes[i].pos, e);
      tmpVec.y += Math.sin(Math.PI * e) * 1.2;
      tmpQuat.copy(from.quat).slerp(homes[i].quat, e);
      rb.setNextKinematicTranslation(tmpVec);
      rb.setNextKinematicRotation(tmpQuat);
    });
    if (s.t >= 1) {
      s.done = true;
      onRebuilt();
    }
  });

  if (model.uniform) {
    return (
      <InstancedRigidBodies
        ref={instanced}
        instances={instances}
        type={controller.initialType}
        colliders={false}
        colliderNodes={colliderNodes}
      >
        <instancedMesh
          args={[parts[0].geometry, resolveMaterial(parts[0].material, spec), parts.length]}
          frustumCulled={false}
        />
      </InstancedRigidBodies>
    );
  }

  return parts.map((p, i) => (
    <MemoPartBody
      key={i}
      part={p}
      index={i}
      position={homes[i].array}
      type={controller.initialType}
      spec={spec}
      bodiesRef={bodies}
    />
  ));
};

export default BrokenParts;
