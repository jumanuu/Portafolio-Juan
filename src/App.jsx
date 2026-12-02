import { lazy, Suspense, useEffect, useLayoutEffect, useState } from "react";
import Home from "./pages/Home";
import NeuralBackground from "./components/NeuralBackground";
import LoadingScreen from "./game/ui/LoadingScreen";
import { useLanguage } from "./context/LanguageContext";
import { translations } from "./data/translations";
import "./styles/modeSwitch.css";

// El juego (three.js + Rapier) se descarga solo si se usa el modo juego
const Game = lazy(() => import("./game/Game"));
// Sala de muestras de edificios: herramienta interna en ?showroom
const Showroom = lazy(() => import("./game/showroom/Showroom"));
const IS_SHOWROOM = typeof window !== "undefined" && new URLSearchParams(window.location.search).has("showroom");


const detectWebGL = () => {
  try {
    const canvas = document.createElement("canvas");
    return Boolean(canvas.getContext("webgl2") || canvas.getContext("webgl"));
  } catch {
    return false;
  }
};

const HAS_WEBGL = typeof window !== "undefined" && detectWebGL();

// Por defecto se abre el modo clásico; el juego solo con #game en la URL
const readMode = () => (HAS_WEBGL && window.location.hash === "#game" ? "game" : "classic");

function App() {
  const [mode, setMode] = useState(readMode);
  const { language } = useLanguage();
  const t = translations[language].game;

  // Paleta azul solo en el modo clásico (variables en globals.css)
  useLayoutEffect(() => {
    document.documentElement.classList.toggle("classic", mode === "classic" && !IS_SHOWROOM);
  }, [mode]);

  useEffect(() => {
    const onHashChange = () => setMode(readMode());
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, []);

  const changeMode = (next) => {
    const url = window.location.pathname + window.location.search + (next === "game" ? "#game" : "");
    window.history.replaceState(null, "", url);
    setMode(next);
    window.scrollTo(0, 0);
  };

  if (IS_SHOWROOM && HAS_WEBGL) {
    return (
      <Suspense fallback={<LoadingScreen />}>
        <Showroom />
      </Suspense>
    );
  }

  if (mode === "game") {
    return (
      <Suspense fallback={<LoadingScreen />}>
        <Game onClassic={() => changeMode("classic")} />
      </Suspense>
    );
  }

  return (
    <>
      <NeuralBackground />
      <Home />
      {HAS_WEBGL && (
        <button onClick={() => changeMode("game")} className="mode-switch-btn">
          {t.playMode}
        </button>
      )}
    </>
  );
}

export default App;
