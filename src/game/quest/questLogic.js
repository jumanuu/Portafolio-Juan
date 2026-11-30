import { rideHeight } from "../car/rideHeight";
import { DINO_SPAWN } from "../config/dinoIsland";
import {
  CHARGE_TIME,
  INSTALL_TIME,
  IGNITE_SPEED,
  ISLAND_RETURN,
  PIECE_IDS,
  PORTAL_COOLDOWN,
  TIDE_RINGS,
} from "../config/quest";
import { gameRefs, getImpactVelocity, placeCar, useGameStore } from "../store/useGameStore";

// Lógica de la misión del portal. Los sensores (piezas, anillos, plaza y arco)
// llaman a estas funciones; el estado vive en useGameStore.

const now = () => performance.now();
const get = () => useGameStore.getState();
const set = (patch) => useGameStore.setState(patch);

let toastId = 0;
export const showToast = (key, params = {}) => {
  toastId += 1;
  set({ toast: { key, params, id: toastId } });
};

const isCar = (other) => other?.rigidBodyObject?.name === "car";

// --- Piezas
export const collectPiece = (id, other) => {
  if (!isCar(other)) return;
  const { pieces } = get();
  if (pieces.includes(id)) return;
  const next = [...pieces, id];
  set({ pieces: next });
  gameRefs.shake = Math.max(gameRefs.shake, 0.3);
  showToast(next.length === PIECE_IDS.length ? "allPieces" : "pieceFound", { id, count: next.length });
};

// --- Activación: plaza delante del arco
let chargeTimer = null;
const startCharge = () => {
  clearTimeout(chargeTimer);
  set({ portal: "charging", ringsDone: [], chargeEndsAt: now() + CHARGE_TIME * 1000 });
  showToast("chargeStart", { seconds: CHARGE_TIME });
};

export const enterActivation = (other) => {
  if (!isCar(other)) return;
  const { portal, pieces } = get();
  if (portal === "off") {
    const missing = PIECE_IDS.length - pieces.length;
    if (missing > 0) {
      showToast("missingPieces", { count: missing });
      return;
    }
    // Las piezas vuelan del coche al arco y luego empieza la carga
    set({ portal: "installed", installedAt: now() });
    gameRefs.shake = Math.max(gameRefs.shake, 0.4);
    showToast("installed");
    clearTimeout(chargeTimer);
    chargeTimer = setTimeout(startCharge, INSTALL_TIME * 1000);
    return;
  }
  // Tras un intento fallido, volver a la plaza reinicia la carga
  if (portal === "installed" && now() - get().installedAt > INSTALL_TIME * 1000) startCharge();
};

// --- Anillos de la carga de marea
export const passRing = (index, other) => {
  if (!isCar(other)) return;
  const { portal, ringsDone } = get();
  if (portal !== "charging" || ringsDone.includes(index)) return;
  const done = [...ringsDone, index];
  gameRefs.shake = Math.max(gameRefs.shake, 0.25);
  if (done.length === TIDE_RINGS.length) {
    set({ ringsDone: done, portal: "charged" });
    showToast("charged");
  } else {
    set({ ringsDone: done });
    showToast("ringPassed", { count: done.length, total: TIDE_RINGS.length });
  }
};

// Se llama en cada frame mientras se carga: si se acaba el tiempo, vuelve atrás
export const checkChargeTimeout = () => {
  const { portal, chargeEndsAt } = get();
  if (portal === "charging" && now() > chargeEndsAt) {
    set({ portal: "installed", ringsDone: [] });
    showToast("timeUp");
  }
};

// --- Arco: encenderlo o cruzarlo
export const crossArch = (other) => {
  if (!isCar(other)) return;
  const { portal, portalOnAt } = get();
  if (portal === "charged") {
    if (getImpactVelocity().speed < IGNITE_SPEED) {
      showToast("faster");
      return;
    }
    set({ portal: "on", portalOnAt: now() });
    gameRefs.shake = Math.max(gameRefs.shake, 1);
    // El portal retiene el coche al encenderse (si no, chocaría con el borde de la meseta)
    other.rigidBody?.setLinvel({ x: 0, y: 0, z: 0 }, true);
    gameRefs.lastVelocity = { x: 0, y: 0, z: 0 };
    showToast("portalOn");
    return;
  }
  if (portal === "on" && now() - portalOnAt > PORTAL_COOLDOWN * 1000) travel("dino");
};

// --- Viaje entre la isla y la de los dinosaurios (con fundido blanco en el HUD)
let travelling = false;
const travel = (area) => {
  if (travelling) return;
  travelling = true;
  set({ travelFlash: now() });
  setTimeout(() => {
    if (area === "dino") {
      placeCar(DINO_SPAWN.x, DINO_SPAWN.z, DINO_SPAWN.yaw, rideHeight(DINO_SPAWN.x, DINO_SPAWN.z));
    } else {
      placeCar(ISLAND_RETURN.x, ISLAND_RETURN.z, ISLAND_RETURN.yaw, rideHeight(ISLAND_RETURN.x, ISLAND_RETURN.z));
    }
    set({ area, activeZone: null, dismissedZone: null });
    showToast(area === "dino" ? "arrivedDino" : "backIsland");
    travelling = false;
  }, 350);
};

// Portal de vuelta en la isla de los dinosaurios
export const crossReturnPortal = (other) => {
  if (isCar(other)) travel("island");
};
