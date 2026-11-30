import { memo, useCallback } from "react";
import BreakableBuilding from "../buildings/BreakableBuilding";
import { REBUILD_AFTER } from "../buildings/timing";
import { consumeImpact, gameRefs, getImpactVelocity, useGameStore } from "../store/useGameStore";

// Edificio de la ciudad: la forma y la ruptura vienen de cityLayout (archetype,
// breakStyle); aquí solo vive la lógica de choque con el coche.
const BREAK_SPEED = 7;
const MAX_BROKEN = 3;

const isCar = (other) => other.rigidBodyObject?.name === "car";

const carIsNear = (b) => {
  const car = gameRefs.car;
  if (!car) return false;
  const p = car.translation();
  return Math.abs(p.x - b.x) < b.w / 2 + 2.5 && Math.abs(p.z - b.z) < b.d / 2 + 2.5;
};

const handleBroken = (id) => gameRefs.brokenQueue.push(id);
const handleRebuilt = (id) => {
  gameRefs.brokenQueue = gameRefs.brokenQueue.filter((b) => b !== id);
};

const Building = ({ data }) => {
  const lowQuality = useGameStore((s) => s.lowQuality);

  // Se llama al entrar en el sensor y también al chocar con el bloque sólido
  // (p. ej. si el coche retrocede dentro del sensor y vuelve a embestir).
  const handleImpact = useCallback(({ other }, api) => {
    if (api.isBroken() || !isCar(other)) return;
    const v = getImpactVelocity();
    if (v.speed < BREAK_SPEED) return;
    if (!api.breakNow({ x: v.x, z: v.z, speed: v.speed })) return;
    gameRefs.shake = Math.min(1.4, 0.5 + v.speed * 0.03);
    // El collider intacto ya está desactivado: el coche sigue de largo con su impulso
    other.rigidBody?.setLinvel({ x: v.x * 0.75, y: 0, z: v.z * 0.75 }, true);
    consumeImpact();
  }, []);

  // Con más de MAX_BROKEN edificios rotos, los más antiguos se rearman antes
  const canRebuild = useCallback(
    (age) => {
      const queue = gameRefs.brokenQueue;
      const index = queue.indexOf(data.id);
      const forced = index !== -1 && index < queue.length - MAX_BROKEN;
      return (age > REBUILD_AFTER || forced) && !carIsNear(data);
    },
    [data]
  );

  return (
    <BreakableBuilding
      data={data}
      breakStyle={lowQuality ? "dissolve" : data.breakStyle}
      canRebuild={canRebuild}
      onBroken={handleBroken}
      onRebuilt={handleRebuilt}
      onImpact={handleImpact}
    />
  );
};

export default memo(Building);
