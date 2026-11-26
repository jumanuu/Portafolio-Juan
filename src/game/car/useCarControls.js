import { useKeyboardControls } from "@react-three/drei";
import { gameRefs, useGameStore } from "../store/useGameStore";

const isTyping = () => {
  const el = document.activeElement;
  if (!el) return false;
  const tag = el.tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || el.isContentEditable;
};

const wrapAngle = (a) => Math.atan2(Math.sin(a), Math.cos(a));

// En la vista isométrica, "arriba" en pantalla es (-x, -z) y "derecha" es (+x, -z)
const SQRT1_2 = Math.SQRT1_2;

// Une teclado (manejo tipo tanque) y joystick táctil (rumbo absoluto en pantalla)
export const useCarControls = () => {
  const [, getKeys] = useKeyboardControls();

  return (heading) => {
    const input = { throttle: 0, steer: 0, brake: false, boost: false, reset: false };
    if (!useGameStore.getState().started) return input;

    if (!isTyping()) {
      const keys = getKeys();
      input.throttle = (keys.forward ? 1 : 0) - (keys.backward ? 1 : 0);
      input.steer = (keys.left ? 1 : 0) - (keys.right ? 1 : 0);
      input.brake = keys.brake;
      input.boost = keys.boost;
      input.reset = keys.reset;
    }

    const touch = gameRefs.touch;
    if (touch.active) {
      const magnitude = Math.min(1, Math.hypot(touch.x, touch.y));
      if (magnitude > 0.15) {
        const dx = (touch.x - touch.y) * SQRT1_2;
        const dz = (-touch.x - touch.y) * SQRT1_2;
        const desired = Math.atan2(dx, dz);
        const diff = wrapAngle(desired - heading);
        input.steer = Math.max(-1, Math.min(1, diff * 2.2));
        input.throttle = magnitude;
      }
    }
    if (touch.boost) input.boost = true;
    if (touch.reset) {
      input.reset = true;
      touch.reset = false;
    }
    return input;
  };
};
