import { useEffect, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";

// Avisa (onReady, una sola vez) cuando la escena ya se mueve con fluidez, para
// quitar la pantalla de carga. Al montar se bloquea el hilo principal unos
// segundos (física, colliders, texturas horneadas, shaders): mientras tanto no
// hay frames o llegan muy espaciados. Primero compila los shaders con
// `compileAsync` (en paralelo si el navegador lo permite) y luego espera
// SMOOTH_FRAMES frames seguidos sin tirones. MAX_WAIT es un tope de seguridad.
const SMOOTH_FRAMES = 20;
const MAX_FRAME_DELTA = 0.12; // s: un tirón mayor reinicia la cuenta
const MAX_WAIT = 25000; // ms

const finish = (st, onReadyRef) => {
  if (st.done) return;
  st.done = true;
  onReadyRef.current?.();
};

const SceneReady = ({ onReady }) => {
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  const camera = useThree((s) => s.camera);
  const st = useRef({ compiled: false, smooth: 0, done: false });
  const onReadyRef = useRef(onReady);

  useEffect(() => {
    onReadyRef.current = onReady;
  }, [onReady]);

  useEffect(() => {
    let alive = true;
    const markCompiled = () => {
      if (alive) st.current.compiled = true;
    };
    try {
      Promise.resolve(gl.compileAsync?.(scene, camera)).then(markCompiled, markCompiled);
    } catch {
      markCompiled();
    }
    const state = st.current;
    const timer = setTimeout(() => finish(state, onReadyRef), MAX_WAIT);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [gl, scene, camera]);

  useFrame((_, delta) => {
    const s = st.current;
    if (s.done) return;
    s.smooth = delta < MAX_FRAME_DELTA ? s.smooth + 1 : 0;
    if (s.compiled && s.smooth >= SMOOTH_FRAMES) finish(s, onReadyRef);
  });

  return null;
};

export default SceneReady;
