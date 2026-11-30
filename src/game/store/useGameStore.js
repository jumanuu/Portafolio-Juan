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

  // --- Misión del portal (no se guarda: cada visita empieza de cero). La lógica
  // está en quest/questLogic.js; aquí solo el estado.
  pieces: [], // ids recogidos (config/quest.js PIECES)
  // off → installed (piezas en el arco) → charging (anillos) → charged → on
  portal: "off",
  installedAt: 0, // performance.now() al colocar las piezas (animación de vuelo)
  ringsDone: [], // índices de anillos cruzados durante la carga
  chargeEndsAt: 0, // performance.now() en que se acaba el tiempo de la carga
  portalOnAt: 0, // performance.now() al encenderse
  area: "island", // "island" | "plain"
  travelFlash: 0, // performance.now() del último viaje por el portal (fundido blanco)
  toast: null, // { key, params, id } aviso temporal del HUD
  setQuest: (patch) => set(patch),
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
  water: { inWater: false, submerged: false }, // modo submarino del coche
  crash: null, // vuelo del coche tras chocar un árbol a alta velocidad (lo maneja Car.jsx)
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

// Choques fuertes: si el coche iba rápido HACIA el obstáculo sale volando hacia
// atrás (Car.jsx maneja el vuelo con gameRefs.crash); a poca velocidad, o si solo
// lo roza de lado, no pasa nada. `other` es el otro lado del evento de colisión.
const CRASH_SPEED = 14; // velocidad hacia el obstáculo (u/s) a partir de la que sale volando
const randomSpin = () => (Math.random() < 0.5 ? -1 : 1) * (2 + Math.random() * 2);

// (nx, nz): normal del obstáculo hacia el coche. Devuelve si el coche salió volando.
const launchCar = (nx, nz, other) => {
  if (!gameRefs.car || gameRefs.crash || other?.rigidBodyObject?.name !== "car") return false;
  const v = getImpactVelocity();
  const approach = -(v.x * nx + v.z * nz);
  if (approach < CRASH_SPEED) return false;
  const back = 6 + approach * 0.45;
  gameRefs.crash = { vx: nx * back, vz: nz * back, vy: 7 + approach * 0.22, spin: randomSpin(), t: 0 };
  gameRefs.shake = Math.max(gameRefs.shake, 0.8);
  consumeImpact();
  return true;
};

// Obstáculo puntual en (x, z): árboles, palmeras, farolas
export const crashAt = (x, z, other) => {
  const car = gameRefs.car;
  if (!car) return false;
  const p = car.translation();
  const nx = p.x - x;
  const nz = p.z - z;
  const len = Math.hypot(nx, nz) || 1;
  return launchCar(nx / len, nz / len, other);
};

const yawQuat = (yaw) => ({ x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) });

export const placeCar = (x, z, yaw, y = 0.05) => {
  const rb = gameRefs.car;
  if (!rb) return;
  rb.setTranslation({ x, y, z }, true);
  rb.setLinvel({ x: 0, y: 0, z: 0 }, true);
  rb.setAngvel({ x: 0, y: 0, z: 0 }, true);
  if (yaw !== undefined) rb.setRotation(yawQuat(yaw), true);
  gameRefs.lastVelocity = { x: 0, y: 0, z: 0 };
  gameRefs.velocityHistory = [];
  gameRefs.lastImpact = null;
  gameRefs.crash = null;
  gameRefs.snapCamera = true;
};

// Viaje rápido y minimapa: siempre a la isla (también desde la planicie)
export const teleportTo = ([x, z]) => {
  placeCar(x, z);
  useGameStore.setState({ area: "island" });
  useGameStore.getState().start();
};
