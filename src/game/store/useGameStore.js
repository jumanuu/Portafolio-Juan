import { create } from "zustand";

const detectLowQuality = () => {
  if (typeof window === "undefined") return false;
  const coarse = window.matchMedia?.("(pointer: coarse)").matches;
  const cores = navigator.hardwareConcurrency || 8;
  return Boolean(coarse) || cores <= 4;
};

const LOW_QUALITY = detectLowQuality();

export const IS_TOUCH = typeof window !== "undefined" && Boolean(window.matchMedia?.("(pointer: coarse)").matches);

// Estado que dispara renders de React (UI y zonas)
export const useGameStore = create((set, get) => ({
  started: false,
  start: () => set({ started: true }),

  activeZone: null,
  dismissedZone: null,
  enterZone: (id) => set({ activeZone: id, dismissedZone: null }),
  exitZone: (id) => {
    if (get().activeZone === id) set({ activeZone: null, dismissedZone: null });
  },
  dismissPanel: () => set({ dismissedZone: get().activeZone }),
  reopenPanel: () => set({ dismissedZone: null }),

  lowQuality: LOW_QUALITY,
  bloom: !LOW_QUALITY,
  setBloom: (bloom) => set({ bloom }),

  showHelp: false,
  toggleHelp: () => set((s) => ({ showHelp: !s.showHelp })),
}));

// Estado mutable por frame: no pasa por React para no re-renderizar 60 veces por segundo.
export const gameRefs = {
  car: null, // RapierRigidBody del coche
  lastVelocity: { x: 0, y: 0, z: 0 },
  heading: 0,
  touch: { x: 0, y: 0, active: false, boost: false, reset: false },
  shake: 0,
  snapCamera: false,
  brokenQueue: [],
  alienHits: 0,
  propHits: 0,
  velocityHistory: [],
  lastImpact: null,
  step: 0,
};

const HISTORY_STEPS = 8; // ~0.13 s a 60 Hz
const IMPACT_MEMORY_STEPS = 60; // ~1 s
const IMPACT_DROP = 4; // caída de velocidad (u/s) en un paso que cuenta como choque

export const recordCarVelocity = (v) => {
  const history = gameRefs.velocityHistory;
  history.push(v);
  if (history.length > HISTORY_STEPS) history.shift();
  gameRefs.step += 1;
};

// Se llama al inicio de cada paso del coche: si la física lo frenó de golpe
// respecto a la velocidad que se le dio en el paso anterior, hubo un choque.
export const detectImpact = (current) => {
  const prev = gameRefs.lastVelocity;
  const prevSpeed = Math.hypot(prev.x, prev.z);
  if (prevSpeed - Math.hypot(current.x, current.z) > IMPACT_DROP) {
    gameRefs.lastImpact = { x: prev.x, y: prev.y, z: prev.z, speed: prevSpeed, step: gameRefs.step };
  }
};

// Velocidad del coche justo antes del impacto. Los eventos de colisión llegan
// al final del frame y con FPS bajos Rapier da varios pasos por frame: para
// entonces el coche ya chocó y se frenó. Por eso se usa la mayor velocidad
// entre los últimos pasos y el último frenazo detectado.
export const getImpactVelocity = () => {
  let best = gameRefs.lastVelocity;
  let bestSpeed = Math.hypot(best.x, best.z);
  const candidates = [...gameRefs.velocityHistory];
  const impact = gameRefs.lastImpact;
  if (impact && gameRefs.step - impact.step <= IMPACT_MEMORY_STEPS) candidates.push(impact);
  for (const v of candidates) {
    const speed = Math.hypot(v.x, v.z);
    if (speed > bestSpeed) {
      best = v;
      bestSpeed = speed;
    }
  }
  return { x: best.x, y: best.y, z: best.z, speed: bestSpeed };
};

// El frenazo ya se usó para romper algo: no debe romper otro edificio
export const consumeImpact = () => {
  gameRefs.lastImpact = null;
};

const yawQuat = (yaw) => ({ x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) });

export const placeCar = (x, z, yaw) => {
  const rb = gameRefs.car;
  if (!rb) return;
  rb.setTranslation({ x, y: 0.3, z }, true);
  rb.setLinvel({ x: 0, y: 0, z: 0 }, true);
  rb.setAngvel({ x: 0, y: 0, z: 0 }, true);
  if (yaw !== undefined) rb.setRotation(yawQuat(yaw), true);
  gameRefs.lastVelocity = { x: 0, y: 0, z: 0 };
  gameRefs.velocityHistory = [];
  gameRefs.lastImpact = null;
  gameRefs.snapCamera = true;
};

export const teleportTo = ([x, z]) => {
  placeCar(x, z);
  useGameStore.getState().start();
};
