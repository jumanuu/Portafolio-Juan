import { gameRefs } from "../store/useGameStore";
import { canWalk, carInfo, toastEvery } from "./dinoLogic";

// Peleas entre dinosaurios. De vez en cuando un T-Rex sale a cazar al dino
// tranquilo más cercano; al alcanzarlo pelean FIGHT_TIME segundos y luego cada
// uno huye del otro FLEE_TIME segundos.
// - Triceratops: el resto de la manada embiste al T-Rex y lo manda a volar.
// - Velociraptor: el resto de la manada sale corriendo.
// - Anquilosaurio: le responde con coletazos.
// Cada estado (gameRefs.dino.all) lleva `kind`, `fight` (la pelea en curso) y
// `flee` ({ from: [x, z], t }); cada componente cambia su propio modo al verlos.

export const FIGHT_TIME = 5;
export const FLEE_TIME = 3;
export const HUNT_RANGE = 100;
export const HUNT_EVERY = [15, 30]; // segundos entre cacerías de cada T-Rex
const TOAST_RANGE = 90;

// Distancia (entre centros) a la que el T-Rex empieza a pelear
export const FIGHT_REACH = { trike: 6, raptor: 4.6, anky: 6.6 };

const PREY_KINDS = ["trike", "raptor", "anky"];
// Modos en los que un dino está tranquilo y se le puede cazar
const CALM = {
  trike: ["graze", "recover"],
  raptor: ["idle", "return"],
  anky: ["walk"],
};

const fights = new Set();

export const huntEvery = () => HUNT_EVERY[0] + Math.random() * (HUNT_EVERY[1] - HUNT_EVERY[0]);

const carNear = (x, z) => {
  const car = carInfo();
  return car && Math.hypot(car.x - x, car.z - z) < TOAST_RANGE;
};

// El dino tranquilo más cercano al T-Rex (o null)
export const findPrey = (rex) => {
  let best = null;
  let bestD = HUNT_RANGE;
  Object.values(gameRefs.dino.all).forEach((s) => {
    if (!s || !PREY_KINDS.includes(s.kind)) return;
    if (s.fight || s.flee || s.huntedBy || !CALM[s.kind].includes(s.mode)) return;
    if (!canWalk(s.pos.x, s.pos.z)) return;
    const d = Math.hypot(s.pos.x - rex.pos.x, s.pos.z - rex.pos.z);
    if (d < bestD) {
      bestD = d;
      best = s;
    }
  });
  return best;
};

export const startFight = (rex, prey) => {
  const fight = { rex, prey, kind: prey.kind, t: 0, over: false };
  fights.add(fight);
  rex.fight = fight;
  prey.fight = fight;
  prey.huntedBy = null;
  if (carNear(rex.pos.x, rex.pos.z)) {
    const key = { trike: "trexVsTrike", raptor: "trexVsRaptor", anky: "trexVsAnky" }[prey.kind];
    toastEvery(key, 8);
  }
  return fight;
};

// Termina la pelea: cada uno huye del otro
export const endFight = (fight) => {
  if (!fight || fight.over) return;
  fight.over = true;
  fights.delete(fight);
  const { rex, prey } = fight;
  rex.fight = null;
  prey.fight = null;
  rex.flee = { from: [prey.pos.x, prey.pos.z], t: 0 };
  prey.flee = { from: [rex.pos.x, rex.pos.z], t: 0 };
};

// Pelea en curso contra otro dino de ese tipo (para que la manada reaccione)
export const herdAlarm = (kind, self) => {
  for (const f of fights) {
    if (!f.over && f.kind === kind && f.prey !== self) return f;
  }
  return null;
};

// Dirección (yaw) para huir de `from`
export const fleeYaw = (s) => Math.atan2(s.pos.x - s.flee.from[0], s.pos.z - s.flee.from[1]);

// Avanza la huida; devuelve true cuando ya pasó FLEE_TIME (y la borra)
export const stepFlee = (s, dt) => {
  s.flee.t += dt;
  if (s.flee.t < FLEE_TIME) return false;
  s.flee = null;
  return true;
};

// La manada de triceratops manda a volar al T-Rex en la dirección (nx, nz).
// Acorta el vuelo hasta que caiga en tierra firme.
const THROW_GRAVITY = 26;
export const throwRex = (rex, nx, nz) => {
  if (rex.thrown) return false;
  const vy = 13;
  const time = (2 * vy) / THROW_GRAVITY;
  let speed = 16;
  while (speed > 2 && !canWalk(rex.pos.x + nx * speed * time, rex.pos.z + nz * speed * time)) speed -= 2;
  rex.thrown = { vx: nx * speed, vz: nz * speed, vy, y: 0, t: 0, gravity: THROW_GRAVITY, roll: Math.random() < 0.5 ? -1 : 1 };
  endFight(rex.fight);
  if (carNear(rex.pos.x, rex.pos.z)) {
    toastEvery("trikesThrowRex", 8);
    gameRefs.shake = Math.max(gameRefs.shake, 0.5);
  }
  return true;
};

// Coletazo del anquilosaurio: empuja al T-Rex hacia (nx, nz)
export const tailHitRex = (rex, nx, nz) => {
  rex.hit = { vx: nx * 9, vz: nz * 9, t: 0 };
  const car = carInfo();
  if (car && Math.hypot(car.x - rex.pos.x, car.z - rex.pos.z) < 40) gameRefs.shake = Math.max(gameRefs.shake, 0.3);
};
