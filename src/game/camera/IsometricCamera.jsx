import { useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { OrthographicCamera } from "@react-three/drei";
import { Vector3 } from "three";
import { CAR_SPAWN } from "../config/cityLayout";
import { gameRefs } from "../store/useGameStore";

// Desfase fijo en la diagonal (1, 1, 1): vista isométrica clásica
const OFFSET = new Vector3(40, 40, 40);
const LOOK_AHEAD = 0.25;

const prefersReducedMotion = () =>
  typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

const IsometricCamera = () => {
  const camera = useRef(null);
  const size = useThree((s) => s.size);
  const zoom = useMemo(
    () => Math.max(14, Math.min(30, Math.min(size.width, size.height * 1.6) / 52)),
    [size.width, size.height]
  );
  const target = useMemo(() => new Vector3(CAR_SPAWN.x, 0, CAR_SPAWN.z), []);
  const desired = useMemo(() => new Vector3(), []);
  const reducedMotion = useMemo(() => prefersReducedMotion(), []);

  useFrame((_, rawDelta) => {
    const cam = camera.current;
    const car = gameRefs.car;
    if (!cam || !car) return;
    const delta = Math.min(rawDelta, 0.1);
    const p = car.translation();
    const v = gameRefs.lastVelocity;
    desired.set(p.x + v.x * LOOK_AHEAD, 0, p.z + v.z * LOOK_AHEAD);

    if (gameRefs.snapCamera) {
      target.copy(desired);
      gameRefs.snapCamera = false;
    } else {
      target.lerp(desired, 1 - Math.exp(-4 * delta));
    }

    cam.position.copy(target).add(OFFSET);
    if (gameRefs.shake > 0 && !reducedMotion) {
      const s = gameRefs.shake * 0.6;
      cam.position.x += (Math.random() - 0.5) * s;
      cam.position.y += (Math.random() - 0.5) * s;
      cam.position.z += (Math.random() - 0.5) * s;
    }
    gameRefs.shake = Math.max(0, gameRefs.shake - delta * 2.5);
    cam.lookAt(target);
  });

  return (
    <OrthographicCamera
      ref={camera}
      makeDefault
      zoom={zoom}
      near={0.1}
      far={400}
      position={[CAR_SPAWN.x + OFFSET.x, OFFSET.y, CAR_SPAWN.z + OFFSET.z]}
    />
  );
};

export default IsometricCamera;
