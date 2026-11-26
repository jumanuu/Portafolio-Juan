// ~6 s en total desde el choque hasta que el edificio vuelve a estar en pie
export const REBUILD_AFTER = 4.6;
export const REBUILD_TIME = 1.4;

export const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

export const clamp01 = (v) => Math.max(0, Math.min(1, v));
