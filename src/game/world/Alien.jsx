import { memo, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { CapsuleCollider, CylinderCollider, RigidBody, useRapier } from "@react-three/rapier";
import { CapsuleGeometry, Euler, MeshStandardMaterial, OctahedronGeometry, Quaternion, SphereGeometry, Vector3 } from "three";
import CritterModel from "./critterModel";
import { city, MAP_HALF, isBlocked, nearestRoadPoint } from "../config/cityLayout";
import { groundHeight } from "../config/islandShape";
import { groups } from "../config/collisionGroups";
import { gameRefs, getImpactVelocity } from "../store/useGameStore";
import ShadowCaster from "./ShadowCaster";
import { getNeonMaterial, neon } from "./materials";

// Geometrías compartidas por todos los aliens
const geo = {
  body: new CapsuleGeometry(0.26, 0.42, 4, 10),
  head: new SphereGeometry(0.42, 18, 14),
  eye: new SphereGeometry(0.12, 12, 8),
  stalk: new CapsuleGeometry(0.025, 0.34, 2, 4),
  tip: new SphereGeometry(0.07, 8, 6),
  leg: new CapsuleGeometry(0.08, 0.22, 2, 6),
  arm: new CapsuleGeometry(0.06, 0.28, 2, 6),
  star: new OctahedronGeometry(0.09),
};

const skinMaterials = new Map();
const getSkin = (hex) => {
  if (!skinMaterials.has(hex)) {
    skinMaterials.set(
      hex,
      new MeshStandardMaterial({ color: hex, roughness: 0.45, metalness: 0.05, emissive: neon(hex, 0.18) })
    );
  }
  return skinMaterials.get(hex);
};

// Ojos negros brillantes, iguales para todos los aliens
const EYE_MATERIAL = new MeshStandardMaterial({ color: "#020104", roughness: 0.08, metalness: 0.7 });

const UP_TIME = 0.6;
const DIZZY_TIME = 1.6;
const STAR_ANGLES = [0, (Math.PI * 2) / 3, (Math.PI * 4) / 3];

const yawQuat = (yaw, out = new Quaternion()) => out.set(0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2));
const lerpAngle = (a, b, t) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * t;
const tmpQuat = new Quaternion();
const forwardVec = new Vector3();

const groundY = (x, z) => Math.max(groundHeight(x, z) ?? 0, -0.6);

// Índice del punto de un camino más cercano a (x, z)
const nearestPathIndex = (path, x, z) => {
  let best = 0;
  let bestD = Infinity;
  path.points.forEach(([px, pz], i) => {
    const d = (px - x) ** 2 + (pz - z) ** 2;
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  });
  return best;
};

const pickTarget = (data, st) => {
  if (data.mode === "road") {
    // Avanza al siguiente punto de la acera; en un camino abierto da la vuelta al final
    const path = city.paths[data.path];
    const n = path.points.length;
    let next = st.idx + st.dir;
    if (path.closed) next = (next + n) % n;
    else if (next < 0 || next >= n) {
      st.dir = -st.dir;
      next = st.idx + st.dir;
    }
    st.idx = next;
    st.target = [...path.points[next]];
    return;
  }
  if (data.mode === "rest") {
    st.target = [data.towel.x, data.towel.z];
    return;
  }
  const angle = Math.random() * Math.PI * 2;
  const dist = Math.random() * data.home.radius;
  st.target = [data.home.center[0] + Math.cos(angle) * dist, data.home.center[1] + Math.sin(angle) * dist];
};

const AlienModel = ({ data, legLRef, legRRef, armLRef, armRRef, starsRef }) => {
  const skin = getSkin(data.skin);
  const tip = getNeonMaterial(data.tip, 2.6);
  return (
    <group scale={data.scale}>
      <mesh geometry={geo.body} material={skin} position={[0, 0.62, 0]} />
      <mesh geometry={geo.head} material={skin} position={[0, 1.22, 0]} scale={[1.08, 0.86, 1]} />
      {[0.17, -0.17].map((x) => (
        <mesh key={x} geometry={geo.eye} material={EYE_MATERIAL} position={[x, 1.25, 0.33]} scale={[1.25, 0.75, 0.6]} rotation={[0, 0, x > 0 ? -0.35 : 0.35]} />
      ))}
      {[0.14, -0.14].map((x) => (
        <group key={x} position={[x, 1.55, -0.02]} rotation={[0, 0, x > 0 ? -0.35 : 0.35]}>
          <mesh geometry={geo.stalk} material={skin} position={[0, 0.17, 0]} />
          <mesh geometry={geo.tip} material={tip} position={[0, 0.38, 0]} />
        </group>
      ))}
      <group ref={legLRef} position={[0.12, 0.38, 0]}>
        <mesh geometry={geo.leg} material={skin} position={[0, -0.18, 0]} />
      </group>
      <group ref={legRRef} position={[-0.12, 0.38, 0]}>
        <mesh geometry={geo.leg} material={skin} position={[0, -0.18, 0]} />
      </group>
      <group ref={armLRef} position={[0.3, 0.82, 0]} rotation={[0, 0, 0.35]}>
        <mesh geometry={geo.arm} material={skin} position={[0, -0.2, 0]} />
      </group>
      <group ref={armRRef} position={[-0.3, 0.82, 0]} rotation={[0, 0, -0.35]}>
        <mesh geometry={geo.arm} material={skin} position={[0, -0.2, 0]} />
      </group>
      <group ref={starsRef} position={[0, 1.85, 0]} visible={false}>
        {STAR_ANGLES.map((a) => (
          <mesh key={a} geometry={geo.star} material={getNeonMaterial("#ffe14d", 3)} position={[Math.cos(a) * 0.38, 0, Math.sin(a) * 0.38]} />
        ))}
      </group>
    </group>
  );
};

const Alien = ({ data }) => {
  const body = useRef(null);
  const legL = useRef(null);
  const legR = useRef(null);
  const armL = useRef(null);
  const armR = useRef(null);
  const stars = useRef(null);
  const st = useRef(null);
  const { rapier } = useRapier();
  // Aliens de playa: tumbados boca arriba sobre la toalla, con la cabeza hacia tierra
  const rest = useMemo(() => {
    if (data.mode !== "rest") return null;
    const { x, z, yaw } = data.towel;
    return {
      y: groundY(x, z) + 0.3 * data.scale,
      quat: new Quaternion().setFromEuler(new Euler(-Math.PI / 2, yaw + Math.PI, 0, "YXZ")),
    };
  }, [data]);

  const ensureState = () => {
    if (!st.current) {
      st.current = {
        mode: data.mode === "rest" ? "resting" : "walking",
        timer: 0,
        pause: Math.random() * 2,
        pos: { x: data.start[0], z: data.start[1] },
        yaw: Math.random() * Math.PI * 2,
        idx: data.idx ?? 0,
        dir: data.dir ?? 1,
        target: [...data.start],
        from: new Vector3(),
        fromQ: new Quaternion(),
        toQ: new Quaternion(),
        to: [0, 0],
        upT: 0,
      };
    }
    return st.current;
  };

  const startWalking = (s) => {
    s.mode = "walking";
    s.timer = 0;
    s.pause = 0.3 + Math.random();
    if (data.mode === "road") {
      // Vuelve al punto más cercano de su acera para seguir caminando
      const path = city.paths[data.path];
      s.idx = nearestPathIndex(path, s.pos.x, s.pos.z);
      s.target = [...path.points[s.idx]];
    } else if (data.mode === "rest") {
      s.target = [data.towel.x, data.towel.z];
    } else {
      s.target = [...data.home.center];
    }
    if (stars.current) stars.current.visible = false;
  };

  const handleHit = ({ other }) => {
    if (other.rigidBodyObject?.name !== "car") return;
    const rb = body.current;
    const s = ensureState();
    if (!rb || (s.mode === "knocked" && s.timer < 0.3)) return;
    const carPos = other.rigidBody.translation();
    const p = rb.translation();
    const v = getImpactVelocity();
    const speed = v.speed;
    let ax = p.x - carPos.x;
    let az = p.z - carPos.z;
    const len = Math.hypot(ax, az) || 1;
    ax /= len;
    az /= len;
    const push = 3 + speed * 0.35;
    rb.setBodyType(rapier.RigidBodyType.Dynamic, true);
    rb.setLinvel({ x: v.x * 0.7 + ax * push, y: Math.min(5 + speed * 0.45, 15), z: v.z * 0.7 + az * push }, true);
    rb.setAngvel(
      { x: (Math.random() - 0.5) * 14, y: (Math.random() - 0.5) * 10, z: (Math.random() - 0.5) * 14 },
      true
    );
    s.mode = "knocked";
    s.timer = 0;
    if (stars.current) stars.current.visible = false;
    gameRefs.shake = Math.max(gameRefs.shake, 0.2);
    gameRefs.alienHits += 1;
  };

  const startGettingUp = (rb, s) => {
    const p = rb.translation();
    const r = rb.rotation();
    rb.setBodyType(rapier.RigidBodyType.KinematicPositionBased, true);
    let tx = Math.max(-MAP_HALF + 3, Math.min(MAP_HALF - 3, p.x));
    let tz = Math.max(-MAP_HALF + 3, Math.min(MAP_HALF - 3, p.z));
    if (isBlocked(tx, tz, 0.6)) [tx, tz] = nearestRoadPoint(tx, tz);
    s.from.set(p.x, Math.max(p.y, 0), p.z);
    s.fromQ.set(r.x, r.y, r.z, r.w);
    forwardVec.set(0, 0, 1).applyQuaternion(s.fromQ);
    const yaw = Math.hypot(forwardVec.x, forwardVec.z) > 0.2 ? Math.atan2(forwardVec.x, forwardVec.z) : s.yaw;
    s.yaw = yaw;
    yawQuat(yaw, s.toQ);
    s.to = [tx, tz];
    s.toY = groundY(tx, tz);
    s.upT = 0;
    s.mode = "gettingUp";
  };

  useFrame((state, rawDelta) => {
    const rb = body.current;
    if (!rb) return;
    const s = ensureState();
    const dt = Math.min(rawDelta, 0.1);
    const t = state.clock.elapsedTime + data.id;
    s.timer += dt;
    let legSwing = 0;
    let armSwing = 0;

    if (s.mode === "walking") {
      const dx = s.target[0] - s.pos.x;
      const dz = s.target[1] - s.pos.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 0.25 && data.mode === "rest") {
        s.mode = "resting";
      } else if (dist < 0.25) {
        s.pause -= dt;
        if (s.pause <= 0) {
          pickTarget(data, s);
          s.pause = data.mode === "plaza" ? 0.5 + Math.random() * 2.5 : Math.random() * 0.6;
        }
      } else {
        const step = Math.min(dist, data.speed * dt);
        s.pos.x += (dx / dist) * step;
        s.pos.z += (dz / dist) * step;
        s.yaw = lerpAngle(s.yaw, Math.atan2(dx, dz), 1 - Math.exp(-8 * dt));
        legSwing = Math.sin(t * 7 * data.speed) * 0.6;
        armSwing = -legSwing * 0.6;
      }
      rb.setNextKinematicTranslation({ x: s.pos.x, y: groundY(s.pos.x, s.pos.z) + Math.abs(legSwing) * 0.06, z: s.pos.z });
      rb.setNextKinematicRotation(yawQuat(s.yaw, tmpQuat));
    } else if (s.mode === "resting") {
      const breathe = Math.sin(t * 1.6);
      rb.setNextKinematicTranslation({ x: data.towel.x, y: rest.y + breathe * 0.01, z: data.towel.z });
      rb.setNextKinematicRotation(rest.quat);
    } else if (s.mode === "knocked") {
      const p = rb.translation();
      if (p.y < -8 || Math.abs(p.x) > MAP_HALF + 6 || Math.abs(p.z) > MAP_HALF + 6) {
        // Se salió del mapa: reaparece en su punto de inicio
        rb.setBodyType(rapier.RigidBodyType.KinematicPositionBased, true);
        rb.setTranslation({ x: data.start[0], y: 0, z: data.start[1] }, true);
        s.pos = { x: data.start[0], z: data.start[1] };
        startWalking(s);
      } else {
        const v = rb.linvel();
        const speed = Math.hypot(v.x, v.y, v.z);
        if ((s.timer > 1.2 && speed < 0.6) || s.timer > 3.5) startGettingUp(rb, s);
        legSwing = Math.sin(t * 26) * 0.9;
        armSwing = Math.cos(t * 24) * 1.2;
      }
    } else if (s.mode === "gettingUp") {
      s.upT = Math.min(1, s.upT + dt / UP_TIME);
      const e = 1 - Math.pow(1 - s.upT, 3);
      const x = s.from.x + (s.to[0] - s.from.x) * e;
      const z = s.from.z + (s.to[1] - s.from.z) * e;
      const y = s.from.y * (1 - e) + s.toY * e + Math.sin(Math.PI * e) * 0.6;
      rb.setNextKinematicTranslation({ x, y, z });
      rb.setNextKinematicRotation(tmpQuat.copy(s.fromQ).slerp(s.toQ, e));
      if (s.upT >= 1) {
        s.mode = "dizzy";
        s.timer = 0;
        s.pos = { x: s.to[0], z: s.to[1] };
        if (stars.current) stars.current.visible = true;
      }
    } else if (s.mode === "dizzy") {
      rb.setNextKinematicTranslation({ x: s.pos.x, y: groundY(s.pos.x, s.pos.z), z: s.pos.z });
      s.yaw += Math.sin(t * 6) * dt * 1.5;
      rb.setNextKinematicRotation(yawQuat(s.yaw, tmpQuat));
      armSwing = Math.sin(t * 5) * 0.4;
      if (stars.current) stars.current.rotation.y = t * 4;
      if (s.timer > DIZZY_TIME) startWalking(s);
    }

    if (legL.current) legL.current.rotation.x = legSwing;
    if (legR.current) legR.current.rotation.x = -legSwing;
    if (armL.current) armL.current.rotation.x = armSwing;
    if (armR.current) armR.current.rotation.x = -armSwing;
    if (s.mode === "resting" && data.kind !== "critter") {
      // Un brazo detrás de la cabeza y el otro sobre la barriga, respirando
      if (armL.current) armL.current.rotation.set(-2.7, 0, 0.6);
      if (armR.current) armR.current.rotation.set(-0.4 + Math.sin(t * 1.6) * 0.08, 0, -0.5);
    } else if (armL.current && data.kind !== "critter") {
      armL.current.rotation.z = 0.35;
      armR.current.rotation.z = -0.35;
    }
  });

  const critter = data.kind === "critter";
  const Model = critter ? CritterModel : AlienModel;

  return (
    <RigidBody
      ref={body}
      type="kinematicPosition"
      colliders={false}
      position={[data.start[0], 0, data.start[1]]}
      canSleep={false}
    >
      <CapsuleCollider
        args={critter ? [0.3, 0.3] : [0.35, 0.35]}
        position={[0, critter ? 0.5 : 0.7, 0]}
        density={0.6}
        friction={0.8}
        restitution={0.35}
        collisionGroups={groups.alien}
      />
      <CylinderCollider
        sensor
        args={[0.7, 0.8]}
        position={[0, 0.7, 0]}
        collisionGroups={groups.sensor}
        onIntersectionEnter={handleHit}
      />
      <ShadowCaster>
        <Model data={data} legLRef={legL} legRRef={legR} armLRef={armL} armRRef={armR} starsRef={stars} />
      </ShadowCaster>
    </RigidBody>
  );
};

export default memo(Alien);
