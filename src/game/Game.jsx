import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { Canvas } from "@react-three/fiber";
import { KeyboardControls, PerformanceMonitor, Stats } from "@react-three/drei";
import { Physics } from "@react-three/rapier";
import { AnimatePresence } from "framer-motion";
import IsometricCamera from "./camera/IsometricCamera";
import SceneReady from "./SceneReady";
import Car from "./car/Car";
import Effects from "./effects/Effects";
import Hud from "./ui/Hud";
import IntroOverlay from "./ui/IntroOverlay";
import LoadingScreen from "./ui/LoadingScreen";
import Minimap from "./ui/Minimap";
import TouchControls from "./ui/TouchControls";
import QuestHud from "./ui/QuestHud";
import ZonePanel from "./ui/ZonePanel";
import City from "./world/City";
import DinoIsland from "./dino/DinoIsland";
import { DINO_SKY } from "./config/dinoIsland";
import { gameRefs, useGameStore } from "./store/useGameStore";
import "@fontsource/orbitron/500.css";
import "@fontsource/orbitron/700.css";
import "../styles/game.css";

const KEY_MAP = [
  { name: "forward", keys: ["ArrowUp", "KeyW"] },
  { name: "backward", keys: ["ArrowDown", "KeyS"] },
  { name: "left", keys: ["ArrowLeft", "KeyA"] },
  { name: "right", keys: ["ArrowRight", "KeyD"] },
  { name: "brake", keys: ["Space"] },
  { name: "boost", keys: ["ShiftLeft", "ShiftRight"] },
  { name: "reset", keys: ["KeyR"] },
];

// Quita el foco de botones y enlaces tras hacer clic, para que Espacio frene
// el coche en lugar de volver a pulsar el último botón.
const releaseFocus = (e) => {
  const el = e.target.closest?.("button, a");
  if (el) requestAnimationFrame(() => el.blur());
};

const Game = ({ onClassic }) => {
  const lowQuality = useGameStore((s) => s.lowQuality);
  const setBloom = useGameStore((s) => s.setBloom);
  const setDynamicShadows = useGameStore((s) => s.setDynamicShadows);
  const sky = useGameStore((s) => (s.area === "dino" ? DINO_SKY : "#0b0710"));
  const debug = useMemo(() => new URLSearchParams(window.location.search).has("debug"), []);
  // La pantalla «Isla Xenópolis» tapa el montaje (física, shaders, texturas)
  // hasta que la escena se mueve con fluidez (SceneReady)
  const [ready, setReady] = useState(false);
  const onSceneReady = useCallback(() => setReady(true), []);

  // Con ?debug se expone el estado por frame en la consola (window.__game)
  useEffect(() => {
    if (!debug) return;
    window.__game = gameRefs;
    return () => {
      delete window.__game;
    };
  }, [debug]);

  return (
    <div className="game-root" onPointerUpCapture={releaseFocus}>
      <KeyboardControls map={KEY_MAP}>
        <Canvas
          className="game-canvas"
          dpr={lowQuality ? 1 : [1, 1.75]}
          shadows={lowQuality ? false : "soft"}
          gl={{ antialias: !lowQuality, powerPreference: "high-performance" }}
        >
          <color attach="background" args={[sky]} />
          <fog attach="fog" args={[sky, 80, 175]} />
          <PerformanceMonitor
            onDecline={() => {
              setBloom(false);
              setDynamicShadows(false);
            }}
            flipflops={2}
          />
          <Suspense fallback={null}>
            <Physics gravity={[0, -25, 0]} debug={debug}>
              <City />
              <DinoIsland />
              <Car />
            </Physics>
            <IsometricCamera />
            <Effects />
            <SceneReady onReady={onSceneReady} />
          </Suspense>
          {debug && <Stats />}
        </Canvas>
      </KeyboardControls>

      <Hud onClassic={onClassic} />
      <QuestHud />
      <Minimap />
      <ZonePanel />
      <TouchControls />
      {ready && <IntroOverlay onClassic={onClassic} />}
      <AnimatePresence>{!ready && <LoadingScreen key="loading" />}</AnimatePresence>
    </div>
  );
};

export default Game;
