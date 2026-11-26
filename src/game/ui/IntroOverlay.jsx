import { useEffect } from "react";
// eslint-disable-next-line no-unused-vars
import { motion, AnimatePresence } from "framer-motion";
import { Globe } from "lucide-react";
import ControlsList from "./ControlsList";
import { useLanguage } from "../../context/LanguageContext";
import { translations } from "../../data/translations";
import { useGameStore } from "../store/useGameStore";

const IntroOverlay = ({ onClassic }) => {
  const { language, toggleLanguage } = useLanguage();
  const t = translations[language];
  const started = useGameStore((s) => s.started);
  const start = useGameStore((s) => s.start);

  useEffect(() => {
    if (started) return;
    const onKey = (e) => {
      if (e.key === "Enter") start();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [started, start]);

  return (
    <AnimatePresence>
      {!started && (
        <motion.div
          key="intro"
          className="intro-overlay"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.5 }}
        >
          <motion.div
            className="intro-card"
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96 }}
            transition={{ delay: 0.15, duration: 0.5 }}
          >
            <button className="intro-lang" onClick={toggleLanguage}>
              <Globe size={14} />
              {t.language.switch}
            </button>
            <span className="intro-kicker">{t.game.introKicker}</span>
            <h1 className="intro-name">{t.header.name}</h1>
            <p className="intro-role">{t.header.role}</p>
            <p className="intro-text">{t.game.introText}</p>
            <ControlsList t={t.game} />
            <div className="intro-actions">
              <motion.button
                className="intro-btn intro-btn-primary"
                onClick={start}
                whileHover={{ scale: 1.04 }}
                whileTap={{ scale: 0.96 }}
                autoFocus
              >
                {t.game.drive}
              </motion.button>
              <motion.button
                className="intro-btn"
                onClick={onClassic}
                whileHover={{ scale: 1.04 }}
                whileTap={{ scale: 0.96 }}
              >
                {t.game.classic}
              </motion.button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

export default IntroOverlay;
