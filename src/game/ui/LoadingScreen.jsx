import { useState } from "react";
// eslint-disable-next-line no-unused-vars
import { motion } from "framer-motion";
import { useLanguage } from "../../context/LanguageContext";
import { translations } from "../../data/translations";
import "@fontsource/orbitron/700.css";
import "../../styles/loadingScreen.css";

// Pantalla de espera «Isla Xenópolis». Sale mientras se descarga el chunk del
// juego (fallback del Suspense en App.jsx) y luego, encima del juego, hasta que
// la escena va fluida (SceneReady en Game.jsx); al final se desvanece.
// Va en el bundle principal (junto con la fuente) para salir al instante.
//
// Para que no dé tirones mientras el juego bloquea el hilo principal, solo se
// animan `opacity` y `transform` (los anima el compositor): el título tiene una
// capa por color, con su brillo ya pintado, y las capas se funden entre sí.
// Las animaciones arrancan en la fase que marca el reloj de la página, así el
// pulso no salta al pasar de una pantalla a la otra.
const NEON =["#00f0ff", "#ff2bd6", "#b88cff", "#ff7ae6"];
const COLOR_CYCLE = 8000; // ms, igual que en loadingScreen.css
const PULSE_CYCLE = 2400;

const phaseDelays = () => {
  const now = performance.now();
  return {
    "--color-delay": `${-(now % COLOR_CYCLE)}ms`,
    "--pulse-delay": `${-(now % PULSE_CYCLE)}ms`,
  };
};

const LoadingScreen = () => {
  const { language } = useLanguage();
  const t = translations[language].game;
  const [delays] = useState(phaseDelays);

  return (
    <motion.div
      className="loading-screen"
      style={delays}
      role="status"
      aria-live="polite"
      exit={{ opacity: 0 }}
      transition={{ duration: 0.6, ease: "easeOut" }}
    >
      <div className="loading-halo" aria-hidden="true">
        {NEON.map((c, i) => (
          <span key={c} className="loading-halo-layer" style={{ "--c": c, "--i": i }} />
        ))}
      </div>
      <h1 className="loading-title" aria-label={t.loadingTitle}>
        <span className="loading-title-base" aria-hidden="true">
          {t.loadingTitle}
        </span>
        {NEON.map((c, i) => (
          <span key={c} className="loading-title-layer" style={{ "--c": c, "--i": i }} aria-hidden="true">
            {t.loadingTitle}
          </span>
        ))}
      </h1>
      <p className="loading-sub">{t.loading}</p>
    </motion.div>
  );
};

export default LoadingScreen;
