import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { CircleGeometry, MeshBasicMaterial } from "three";
import { PTEROS } from "../config/dinoIsland";
import { WATER_LEVEL } from "../config/islandShape";
import { gameRefs, useGameStore } from "../store/useGameStore";
import { getGlowTexture } from "../world/materials";
import { carInfo, groundAt, isDinoArea, lerpAngle } from "./dinoLogic";
import { PteroModel } from "./dinoModels";

// Pteranodones: vuelan en círculos sobre el volcán, el prado y la costa,
// alternando aleteo y planeo, con su sombra en el suelo. De vez en cuando uno
// baja en picada, pasa rozando sobre el coche y vuelve a subir. No hacen daño.

const SWOOP_TIME = 3.4;
const REJOIN_TIME = 2.5;
const SWOOP_EVERY = [12, 20];
const SWOOP_RANGE = 80;
const PASS_HEIGHT = 3.2; // altura sobre el coche al pasar

const SHADOW = new CircleGeometry(1, 20);
SHADOW.rotateX(-Math.PI / 2);
const SHADOW_MATERIAL = new MeshBasicMaterial({
  map: getGlowTexture(),
  color: "#000000",
  transparent: true,
  opacity: 0.32,
  depthWrite: false,
});

const orbitPoint = (o, angle, t) => ({
  x: o.center[0] + Math.cos(angle) * o.radius,
  y: o.height + Math.sin(t * 0.6 + o.phase) * 1.2,
  z: o.center[1] + Math.sin(angle) * o.radius,
});
const smooth = (k) => k * k * (3 - 2 * k);

// Bandada compartida: el planificador de picadas elige entre los que vuelan en círculo
const flock = { birds: new Set(), next: SWOOP_EVERY[0] };

const startSwoop = (car) => {
  let best = null;
  let bestD = SWOOP_RANGE;
  flock.birds.forEach((b) => {
    if (b.mode !== "orbit") return;
    const d = Math.hypot(b.p.x - car.x, b.p.z - car.z);
    if (d < bestD) {
      bestD = d;
      best = b;
    }
  });
  if (!best) return;
  const p0 = { ...best.p };
  const cx = car.x + car.vx * 1.4;
  const cz = car.z + car.vz * 1.4;
  const c = { x: cx, y: groundAt(cx, cz) + PASS_HEIGHT, z: cz };
  let dx = c.x - p0.x;
  let dz = c.z - p0.z;
  const len = Math.hypot(dx, dz) || 1;
  dx /= len;
  dz /= len;
  const p2 = { x: c.x + dx * 26, y: best.orbit.height, z: c.z + dz * 26 };
  // Control de la curva: pasa justo por c en la mitad del recorrido
  const ctrl = { x: 2 * c.x - (p0.x + p2.x) / 2, y: 2 * c.y - (p0.y + p2.y) / 2, z: 2 * c.z - (p0.z + p2.z) / 2 };
  best.mode = "swoop";
  best.k = 0;
  best.curve = { p0, ctrl, p2 };
};

const Ptero = ({ orbit }) => {
  const root = useRef(null);
  const tilt = useRef(null);
  const shadow = useRef(null);
  const wingL = useRef(null);
  const wingR = useRef(null);
  const st = useRef(null);

  useEffect(
    () => () => {
      if (st.current) flock.birds.delete(st.current);
    },
    []
  );

  useFrame((state, rawDelta) => {
    const g = root.current;
    if (!g || !isDinoArea()) return;
    const dt = Math.min(rawDelta, 0.1);
    const t = state.clock.elapsedTime;
    const o = orbit;
    if (!st.current) {
      st.current = { orbit: o, mode: "orbit", angle: o.phase, p: orbitPoint(o, o.phase, t), yaw: 0, pitch: 0, k: 0 };
      flock.birds.add(st.current);
      gameRefs.dino.all[`ptero${flock.birds.size - 1}`] = st.current;
    }
    const s = st.current;
    s.angle += o.speed * dt; // el círculo sigue avanzando aunque esté en picada
    const prev = { ...s.p };
    if (s.mode === "orbit") {
      s.p = orbitPoint(o, s.angle, t);
    } else if (s.mode === "swoop") {
      s.k = Math.min(1, s.k + dt / SWOOP_TIME);
      const u = s.k;
      const { p0, ctrl, p2 } = s.curve;
      const a = (1 - u) * (1 - u);
      const m = 2 * (1 - u) * u;
      const c = u * u;
      s.p = { x: a * p0.x + m * ctrl.x + c * p2.x, y: a * p0.y + m * ctrl.y + c * p2.y, z: a * p0.z + m * ctrl.z + c * p2.z };
      if (u >= 1) {
        s.mode = "rejoin";
        s.k = 0;
        s.from = { ...s.p };
      }
    } else {
      s.k = Math.min(1, s.k + dt / REJOIN_TIME);
      const target = orbitPoint(o, s.angle, t);
      const e = smooth(s.k);
      s.p = {
        x: s.from.x + (target.x - s.from.x) * e,
        y: s.from.y + (target.y - s.from.y) * e,
        z: s.from.z + (target.z - s.from.z) * e,
      };
      if (s.k >= 1) s.mode = "orbit";
    }

    // Rumbo e inclinación según el movimiento
    const vx = (s.p.x - prev.x) / Math.max(dt, 1e-3);
    const vy = (s.p.y - prev.y) / Math.max(dt, 1e-3);
    const vz = (s.p.z - prev.z) / Math.max(dt, 1e-3);
    const horiz = Math.hypot(vx, vz);
    if (horiz > 0.5) s.yaw = lerpAngle(s.yaw, Math.atan2(vx, vz), Math.min(1, dt * 4));
    s.pitch += (Math.atan2(-vy, Math.max(horiz, 1)) * 0.8 - s.pitch) * Math.min(1, dt * 4);

    g.position.set(s.p.x, s.p.y, s.p.z);
    g.rotation.set(0, s.yaw, 0);
    if (tilt.current) {
      // Se ladea hacia dentro del círculo
      const bank = s.mode === "orbit" ? -Math.sign(o.speed) * 0.3 : 0;
      tilt.current.rotation.x += (s.pitch - tilt.current.rotation.x) * Math.min(1, dt * 5);
      tilt.current.rotation.z += (bank - tilt.current.rotation.z) * Math.min(1, dt * 3);
    }

    // Aletea al subir y a ratos; si no, planea
    const flapping = vy > 0.6 || (t * 0.22 + o.phase) % 1 < 0.35;
    const wing = flapping ? Math.sin(t * 8 + o.phase) * 0.7 : -0.08;
    if (wingL.current && wingR.current) {
      wingL.current.rotation.z += (wing - wingL.current.rotation.z) * Math.min(1, dt * 14);
      wingR.current.rotation.z = -wingL.current.rotation.z;
    }

    if (shadow.current) {
      const floor = Math.max(groundAt(s.p.x, s.p.z), WATER_LEVEL);
      const size = Math.max(0.8, 3 - (s.p.y - floor) * 0.1);
      shadow.current.position.set(s.p.x, floor + 0.07, s.p.z);
      shadow.current.scale.setScalar(size);
    }
  });

  return (
    <>
      <group ref={root}>
        <group ref={tilt}>
          <PteroModel wingLRef={wingL} wingRRef={wingR} />
        </group>
      </group>
      <mesh ref={shadow} geometry={SHADOW} material={SHADOW_MATERIAL} />
    </>
  );
};

const Pteranodons = () => {
  const lowQuality = useGameStore((s) => s.lowQuality);
  const orbits = useMemo(() => (lowQuality ? PTEROS.slice(0, 3) : PTEROS), [lowQuality]);

  // Cada 12–20 s, el más cercano al coche baja en picada
  useFrame((_, rawDelta) => {
    if (!isDinoArea()) return;
    flock.next -= Math.min(rawDelta, 0.1);
    if (flock.next > 0) return;
    flock.next = SWOOP_EVERY[0] + Math.random() * (SWOOP_EVERY[1] - SWOOP_EVERY[0]);
    const car = carInfo();
    if (car && car.onLand) startSwoop(car);
  });

  return orbits.map((o) => <Ptero key={`${o.radius}-${o.phase}`} orbit={o} />);
};

export default Pteranodons;
