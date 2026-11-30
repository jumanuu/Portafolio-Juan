import { Quaternion, Vector3 } from "three";
import { dinoY, inDinoWorld, isDinoDry, VOLCANO } from "../config/dinoIsland";
import { showToast } from "../quest/questLogic";
import { gameRefs, getImpactVelocity, throwCar, useGameStore } from "../store/useGameStore";

// Lógica compartida de los dinosaurios: estado del coche, movimiento, avisos,
// la mordida del T-Rex y el golpe tipo alien (triceratops y raptores).

export const isDinoArea = () => useGameStore.getState().area === "dino";
export const isCar = (other) => other?.rigidBodyObject?.name === "car";

// Coche: posición, velocidad, rumbo y turbo (null si no está en la isla)
export const carInfo = () => {
  const rb = gameRefs.car;
  if (!rb) return null;
  const p = rb.translation();
  if (!inDinoWorld(p.x, p.z)) return null;
  const v = gameRefs.lastVelocity;
  return {
    x: p.x,
    z: p.z,
    vx: v.x,
    vz: v.z,
    speed: Math.hypot(v.x, v.z),
    heading: gameRefs.heading,
    boost: gameRefs.boost,
    onLand: !gameRefs.water.inWater,
    flying: Boolean(gameRefs.crash),
  };
};

// --- Movimiento
export const yawQuat = (yaw, out = new Quaternion()) => out.set(0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2));
export const angleDelta = (from, to) => Math.atan2(Math.sin(to - from), Math.cos(to - from));
export const lerpAngle = (a, b, t) => a + angleDelta(a, b) * t;
// Gira `yaw` hacia `target` como mucho `maxStep` radianes
export const turnToward = (yaw, target, maxStep) => {
  const d = angleDelta(yaw, target);
  return yaw + Math.max(-maxStep, Math.min(maxStep, d));
};
export const approach = (value, target, step) =>
  value < target ? Math.min(value + step, target) : Math.max(value - step, target);

// Los dinosaurios caminan por tierra firme y rodean el volcán
export const canWalk = (x, z) =>
  isDinoDry(x, z) && Math.hypot(x - VOLCANO.center[0], z - VOLCANO.center[1]) > VOLCANO.radius + 1.5;

// Avanza (x, z) en la dirección `yaw`; si el paso cae en el agua o el volcán, no se mueve
export const stepForward = (pos, yaw, speed, dt) => {
  const nx = pos.x + Math.sin(yaw) * speed * dt;
  const nz = pos.z + Math.cos(yaw) * speed * dt;
  if (!canWalk(nx, nz)) return false;
  pos.x = nx;
  pos.z = nz;
  return true;
};

export const groundAt = (x, z) => dinoY(x, z);

// Punto al azar dentro de un círculo (en tierra firme)
export const randomIn = (place, spread = 1) => {
  for (let i = 0; i < 10; i++) {
    const a = Math.random() * Math.PI * 2;
    const r = Math.sqrt(Math.random()) * place.radius * spread;
    const x = place.center[0] + Math.cos(a) * r;
    const z = place.center[1] + Math.sin(a) * r;
    if (canWalk(x, z)) return [x, z];
  }
  return [...place.center];
};

// --- Avisos con espera, para no repetir el mismo a cada rato
const lastToast = new Map();
export const toastEvery = (key, seconds, params) => {
  const now = performance.now();
  if (now - (lastToast.get(key) ?? -Infinity) < seconds * 1000) return;
  lastToast.set(key, now);
  showToast(key, params);
};

// --- Mordida del T-Rex: destello rojo, chispas y el coche sale volando hacia (nx, nz)
export const biteCar = (nx, nz, power) => {
  const rb = gameRefs.car;
  if (!rb || !throwCar(nx, nz, power)) return false;
  const p = rb.translation();
  gameRefs.crash.sparks = true; // Sparks.jsx suelta chispas del coche durante el vuelo
  gameRefs.sparks = { x: p.x, y: p.y + 0.7, z: p.z, nx, nz, id: performance.now() };
  useGameStore.setState({ biteFlash: performance.now() });
  gameRefs.shake = Math.max(gameRefs.shake, 1.3);
  toastEvery("trexBite", 0);
  return true;
};

// --- Golpe tipo alien (como world/Alien.jsx): sale despedido dando vueltas,
// luego se levanta en su sitio (o en casa si cayó al agua) y queda mareado.
// `weight` > 1 = más pesado (sale menos lejos y gira menos).
export const knock = (rb, rapier, other, weight = 1) => {
  const carPos = other.rigidBody.translation();
  const p = rb.translation();
  const v = getImpactVelocity();
  let ax = p.x - carPos.x;
  let az = p.z - carPos.z;
  const len = Math.hypot(ax, az) || 1;
  ax /= len;
  az /= len;
  const push = (3 + v.speed * 0.35) / weight;
  const carry = 0.7 / weight;
  rb.setBodyType(rapier.RigidBodyType.Dynamic, true);
  rb.setLinvel(
    { x: v.x * carry + ax * push, y: Math.min(5 + v.speed * 0.45, 15) / Math.sqrt(weight), z: v.z * carry + az * push },
    true
  );
  const spin = 1 / weight;
  rb.setAngvel(
    { x: (Math.random() - 0.5) * 14 * spin, y: (Math.random() - 0.5) * 10 * spin, z: (Math.random() - 0.5) * 14 * spin },
    true
  );
  gameRefs.shake = Math.max(gameRefs.shake, 0.25);
};

// Se cayó del mapa o al mar: hay que devolverlo a casa
export const isLost = (rb) => {
  const p = rb.translation();
  return p.y < -6 || !inDinoWorld(p.x, p.z);
};

// ¿Ya dejó de rodar y puede levantarse?
export const isSettled = (rb, timer) => {
  const v = rb.linvel();
  return (timer > 1.2 && Math.hypot(v.x, v.y, v.z) < 0.6) || timer > 3.5;
};

const forwardVec = new Vector3();
// Prepara la animación de levantarse (de la pose tumbada a de pie, mirando hacia delante)
export const beginGetUp = (rb, rapier, s, home) => {
  const p = rb.translation();
  const r = rb.rotation();
  rb.setBodyType(rapier.RigidBodyType.KinematicPositionBased, true);
  let [tx, tz] = [p.x, p.z];
  if (!canWalk(tx, tz)) [tx, tz] = home;
  s.from = { x: p.x, y: Math.max(p.y, dinoY(p.x, p.z)), z: p.z };
  s.fromQ = new Quaternion(r.x, r.y, r.z, r.w);
  forwardVec.set(0, 0, 1).applyQuaternion(s.fromQ);
  if (Math.hypot(forwardVec.x, forwardVec.z) > 0.2) s.yaw = Math.atan2(forwardVec.x, forwardVec.z);
  s.toQ = yawQuat(s.yaw);
  s.to = [tx, tz];
  s.upT = 0;
};

const tmpQuat = new Quaternion();
// Avanza la animación de levantarse; devuelve true al terminar
export const stepGetUp = (rb, s, dt, duration = 0.7) => {
  s.upT = Math.min(1, s.upT + dt / duration);
  const e = 1 - Math.pow(1 - s.upT, 3);
  const x = s.from.x + (s.to[0] - s.from.x) * e;
  const z = s.from.z + (s.to[1] - s.from.z) * e;
  const y = s.from.y * (1 - e) + dinoY(x, z) * e + Math.sin(Math.PI * e) * 0.6;
  rb.setNextKinematicTranslation({ x, y, z });
  rb.setNextKinematicRotation(tmpQuat.copy(s.fromQ).slerp(s.toQ, e));
  if (s.upT < 1) return false;
  s.pos = { x: s.to[0], z: s.to[1] };
  return true;
};

// Coloca un cuerpo cinemático de pie en (pos, yaw)
export const placeKinematic = (rb, pos, yaw, lift = 0) => {
  rb.setNextKinematicTranslation({ x: pos.x, y: dinoY(pos.x, pos.z) + lift, z: pos.z });
  rb.setNextKinematicRotation(yawQuat(yaw, tmpQuat));
};

// Lo devuelve a casa al instante (se cayó al mar o fuera del mapa)
export const resetTo = (rb, rapier, s, home) => {
  rb.setBodyType(rapier.RigidBodyType.KinematicPositionBased, true);
  rb.setTranslation({ x: home[0], y: dinoY(home[0], home[1]), z: home[1] }, true);
  rb.setRotation(yawQuat(s.yaw), true);
  rb.setLinvel({ x: 0, y: 0, z: 0 }, true);
  rb.setAngvel({ x: 0, y: 0, z: 0 }, true);
  s.pos = { x: home[0], z: home[1] };
};
