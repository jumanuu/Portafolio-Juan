import { useLayoutEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import {
  AdditiveBlending,
  CircleGeometry,
  Color,
  CylinderGeometry,
  DoubleSide,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Object3D,
  Quaternion,
  RingGeometry,
  SphereGeometry,
  Vector3,
} from "three";
import { KRAKEN } from "../config/dinoIsland";
import { WATER_LEVEL } from "../config/islandShape";
import { gameRefs, useGameStore } from "../store/useGameStore";
import { neon } from "../world/materials";
import { carInfo, isDinoArea, lerpAngle, toastEvery } from "./dinoLogic";

// Kraken: vive en la fosa del mar. Sus tentáculos asoman del agua; si el coche
// nada cerca, uno lo persigue (con turbo se le escapa). Si lo atrapa, lo envuelve
// y lo arrastra a las profundidades (Car.jsx maneja gameRefs.kraken) y el coche
// reaparece en la playa.

const TENTACLES = 8;
const MANTLE_Y = -13;
const BASE_Y = -11;
const BASE_RADIUS = 3.6;
const IDLE_SPEED = 7;
const HUNT_SPEED = 15; // el coche en el agua: 12,4 normal, 18,6 con turbo
const WRAP_SPEED = 40;
const GRAB_RANGE = 2.6;
const GIVE_UP = 8; // deja de perseguir si el coche se aleja esto más allá de su alcance
const COOLDOWN = 2.5;

const [CX, CZ] = KRAKEN.center;
const SEGMENT = new CylinderGeometry(1, 1, 1, 7, 1, true);
const MANTLE = new SphereGeometry(1, 18, 14);
const EYE = new SphereGeometry(1, 12, 10);
const ABYSS = new CircleGeometry(KRAKEN.radius * 0.75, 32);
ABYSS.rotateX(-Math.PI / 2);
const RIPPLE = new RingGeometry(0.75, 1, 24);
RIPPLE.rotateX(-Math.PI / 2);
const BASE_COLOR = new Color("#4a1640");
const TIP_COLOR = new Color("#e0508f");

const UP = new Vector3(0, 1, 0);
const dir = new Vector3();
const quat = new Quaternion();
const dummy = new Object3D();
const tint = new Color();

// Curva cúbica de Bézier
const bezier = (p0, p1, p2, p3, u, out) => {
  const a = (1 - u) ** 3;
  const b = 3 * (1 - u) ** 2 * u;
  const c = 3 * (1 - u) * u * u;
  const d = u ** 3;
  out.x = a * p0.x + b * p1.x + c * p2.x + d * p3.x;
  out.y = a * p0.y + b * p1.y + c * p2.y + d * p3.y;
  out.z = a * p0.z + b * p1.z + c * p2.z + d * p3.z;
  return out;
};
const moveToward = (p, x, y, z, maxStep) => {
  const dx = x - p.x;
  const dy = y - p.y;
  const dz = z - p.z;
  const d = Math.hypot(dx, dy, dz);
  if (d <= maxStep || d < 1e-4) {
    p.x = x;
    p.y = y;
    p.z = z;
  } else {
    p.x += (dx / d) * maxStep;
    p.y += (dy / d) * maxStep;
    p.z += (dz / d) * maxStep;
  }
};

const Kraken = () => {
  const lowQuality = useGameStore((s) => s.lowQuality);
  const segs = lowQuality ? 10 : 16;
  const tentacles = useRef(null);
  const ripples = useRef(null);
  const mantle = useRef(null);
  const eyes = useRef(null);
  const st = useRef(null);
  const materials = useMemo(
    () => ({
      skin: new MeshStandardMaterial({ color: "#ffffff", roughness: 0.55, emissive: "#3a0a30", emissiveIntensity: 0.6 }),
      mantle: new MeshStandardMaterial({ color: "#5a1a4c", roughness: 0.5, emissive: "#2a0620", emissiveIntensity: 0.6 }),
      eye: new MeshBasicMaterial({ color: neon("#ffe14d", 2.2), toneMapped: false }),
      abyss: new MeshBasicMaterial({ color: "#02040a", transparent: true, opacity: 0.88, depthWrite: false }),
      ripple: new MeshBasicMaterial({
        color: neon("#d8fbff", 1.2),
        toneMapped: false,
        transparent: true,
        opacity: 0.7,
        blending: AdditiveBlending,
        depthWrite: false,
        side: DoubleSide,
      }),
    }),
    []
  );

  // Color degradado de la base a la punta de cada tentáculo
  useLayoutEffect(() => {
    const m = tentacles.current;
    for (let i = 0; i < TENTACLES; i++) {
      for (let k = 0; k < segs; k++) m.setColorAt(i * segs + k, tint.copy(BASE_COLOR).lerp(TIP_COLOR, (k / segs) ** 1.5));
    }
    m.instanceColor.needsUpdate = true;
  }, [segs]);

  useFrame((state, rawDelta) => {
    if (!isDinoArea() || !tentacles.current) return;
    const dt = Math.min(rawDelta, 0.1);
    const t = state.clock.elapsedTime;
    if (!st.current) {
      st.current = {
        hunter: -1,
        cooldown: 0,
        tips: Array.from({ length: TENTACLES }, (_, i) => {
          const a = (i / TENTACLES) * Math.PI * 2;
          return { x: CX + Math.cos(a) * 10, y: -4, z: CZ + Math.sin(a) * 10 };
        }),
      };
      gameRefs.dino.all.kraken = st.current;
    }
    const s = st.current;
    s.cooldown = Math.max(0, s.cooldown - dt);
    const car = carInfo();
    const grab = gameRefs.kraken;
    const rb = gameRefs.car;
    const carPos = rb ? rb.translation() : null;
    const dCar = car ? Math.hypot(car.x - CX, car.z - CZ) : Infinity;
    const swimming = car && !car.onLand && !car.flying && !gameRefs.spin;

    // ¿Empieza o deja la caza?
    if (!grab) {
      if (s.hunter < 0 && swimming && s.cooldown === 0 && dCar < KRAKEN.reach) {
        // Caza con el tentáculo más cercano al coche
        let best = 0;
        let bestD = Infinity;
        s.tips.forEach((p, i) => {
          const d = Math.hypot(p.x - car.x, p.z - car.z);
          if (d < bestD) {
            bestD = d;
            best = i;
          }
        });
        s.hunter = best;
        toastEvery("krakenNear", 10);
      } else if (s.hunter >= 0 && (!swimming || dCar > KRAKEN.reach + GIVE_UP)) {
        s.hunter = -1;
        s.cooldown = COOLDOWN;
      }
    }

    // Tentáculos: posición de la punta, curva desde la base y segmentos
    const m = tentacles.current;
    const r = ripples.current;
    const p0 = { x: 0, y: BASE_Y, z: 0 };
    const p1 = { x: 0, y: 0, z: 0 };
    const p2 = { x: 0, y: 0, z: 0 };
    const a0 = { x: 0, y: 0, z: 0 };
    const a1 = { x: 0, y: 0, z: 0 };
    let ripple = 0;
    for (let i = 0; i < TENTACLES; i++) {
      const ang = (i / TENTACLES) * Math.PI * 2 + Math.sin(t * 0.2 + i) * 0.1;
      const tip = s.tips[i];
      if (grab && carPos) {
        // Envuelve el coche desde todos los lados
        const wa = ang + t * 1.5;
        moveToward(tip, carPos.x + Math.cos(wa) * 1.3, carPos.y + 0.4 + Math.sin(t * 3 + i) * 0.5, carPos.z + Math.sin(wa) * 1.3, WRAP_SPEED * dt);
      } else if (i === s.hunter && car && carPos) {
        // Persigue al coche sin pasar de su alcance
        let hx = car.x - CX;
        let hz = car.z - CZ;
        const hd = Math.hypot(hx, hz);
        const lim = KRAKEN.reach + 2;
        if (hd > lim) {
          hx *= lim / hd;
          hz *= lim / hd;
        }
        moveToward(tip, CX + hx, carPos.y + 0.4, CZ + hz, HUNT_SPEED * dt);
        if (Math.hypot(tip.x - carPos.x, tip.y - carPos.y - 0.4, tip.z - carPos.z) < GRAB_RANGE) {
          gameRefs.kraken = { t: 0, cx: CX, cz: CZ, sx: carPos.x, sy: carPos.y, sz: carPos.z };
          useGameStore.setState({ abyssFlash: performance.now() });
          gameRefs.shake = Math.max(gameRefs.shake, 1);
          toastEvery("krakenGrab", 0);
          s.hunter = -1;
        }
      } else {
        // En reposo: la mitad asoma del agua y se mece; la otra ondula bajo la superficie
        const out = i % 2 === 0;
        const rad = 9 + 5 * Math.sin(t * 0.3 + i * 1.7) + (out ? 3 : 0);
        const y = out ? WATER_LEVEL + 2.2 + 2 * Math.sin(t * 0.8 + i * 1.3) : -4 + Math.sin(t * 0.6 + i) * 1.2;
        moveToward(tip, CX + Math.cos(ang) * rad, y, CZ + Math.sin(ang) * rad, IDLE_SPEED * dt);
      }

      // Curva: sale de la base hacia arriba y llega a la punta curvándose
      p0.x = CX + Math.cos(ang) * BASE_RADIUS;
      p0.z = CZ + Math.sin(ang) * BASE_RADIUS;
      p1.x = p0.x + Math.cos(ang) * 4;
      p1.y = BASE_Y + 9;
      p1.z = p0.z + Math.sin(ang) * 4;
      p2.x = tip.x + (p0.x - tip.x) * 0.25;
      p2.y = tip.y - 5;
      p2.z = tip.z + (p0.z - tip.z) * 0.25;
      // Ondulación perpendicular
      const px = -Math.sin(ang);
      const pz = Math.cos(ang);
      bezier(p0, p1, p2, tip, 0, a0);
      for (let k = 0; k < segs; k++) {
        const u = (k + 1) / segs;
        bezier(p0, p1, p2, tip, u, a1);
        const wave = Math.sin(u * 7 - t * (grab ? 8 : 2.4) + i * 1.9) * 0.9 * u;
        a1.x += px * wave;
        a1.z += pz * wave;
        dir.set(a1.x - a0.x, a1.y - a0.y, a1.z - a0.z);
        const len = dir.length() || 0.01;
        dir.divideScalar(len);
        quat.setFromUnitVectors(UP, dir);
        const radius = 1.05 * (1 - u) + 0.14;
        dummy.position.set((a0.x + a1.x) / 2, (a0.y + a1.y) / 2, (a0.z + a1.z) / 2);
        dummy.quaternion.copy(quat);
        dummy.scale.set(radius, len * 1.08, radius);
        dummy.updateMatrix();
        m.setMatrixAt(i * segs + k, dummy.matrix);
        // Onda donde el tentáculo atraviesa la superficie
        if (ripple < TENTACLES && (a0.y - WATER_LEVEL) * (a1.y - WATER_LEVEL) < 0) {
          const f = (WATER_LEVEL - a0.y) / (a1.y - a0.y);
          dummy.position.set(a0.x + (a1.x - a0.x) * f, WATER_LEVEL + 0.06, a0.z + (a1.z - a0.z) * f);
          dummy.quaternion.identity();
          dummy.scale.setScalar(radius + 0.6 + Math.sin(t * 4 + i) * 0.25);
          dummy.updateMatrix();
          r.setMatrixAt(ripple++, dummy.matrix);
        }
        a0.x = a1.x;
        a0.y = a1.y;
        a0.z = a1.z;
      }
    }
    m.instanceMatrix.needsUpdate = true;
    r.count = ripple;
    r.instanceMatrix.needsUpdate = true;

    // Cuerpo: respira y se asoma cuando caza
    if (mantle.current) {
      const active = s.hunter >= 0 || grab ? 1 : 0;
      const g = mantle.current;
      g.position.y += (MANTLE_Y + active * 3 + Math.sin(t * 0.9) * 0.4 - g.position.y) * Math.min(1, dt * 2);
      const breathe = 1 + Math.sin(t * 1.4) * 0.04;
      g.scale.set(breathe, 1 / breathe, breathe);
      if (car) g.rotation.y = lerpAngle(g.rotation.y, Math.atan2(car.x - CX, car.z - CZ), Math.min(1, dt * 1.5));
    }
    if (eyes.current) {
      const k = s.hunter >= 0 || grab ? 1 : 0.5 + Math.max(0, 1 - dCar / (KRAKEN.reach + 30)) * 0.5;
      eyes.current.scale.setScalar(0.6 + k * 0.5 + Math.sin(t * 6) * 0.03 * k);
    }
  });

  return (
    <group>
      <mesh geometry={ABYSS} material={materials.abyss} position={[CX, -17, CZ]} />
      <group ref={mantle} position={[CX, MANTLE_Y, CZ]}>
        <mesh geometry={MANTLE} material={materials.mantle} scale={[4.2, 6.2, 4.2]} position={[0, 1.5, -1]} rotation={[-0.35, 0, 0]} />
        <group ref={eyes} position={[0, -1, 3]}>
          {[-1, 1].map((side) => (
            <mesh key={side} geometry={EYE} material={materials.eye} position={[side * 1.8, 0, 0]} scale={0.65} />
          ))}
        </group>
      </group>
      <instancedMesh key={segs} ref={tentacles} args={[SEGMENT, materials.skin, TENTACLES * segs]} frustumCulled={false} />
      <instancedMesh ref={ripples} args={[RIPPLE, materials.ripple, TENTACLES]} frustumCulled={false} />
    </group>
  );
};

export default Kraken;
