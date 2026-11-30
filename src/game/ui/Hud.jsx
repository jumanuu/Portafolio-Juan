// eslint-disable-next-line no-unused-vars
import { motion, AnimatePresence } from "framer-motion";
import { CircleHelp, Download, Globe, LayoutList } from "lucide-react";
import ControlsList from "./ControlsList";
import FastTravel from "./FastTravel";
import { useLanguage } from "../../context/LanguageContext";
import { translations } from "../../data/translations";
import { useGameStore } from "../store/useGameStore";

const BASE_PATH = import.meta.env.DEV ? "" : "/Portafolio-Juan";

const Hud = ({ onClassic }) => {
  const { language, toggleLanguage } = useLanguage();
  const t = translations[language];
  const showHelp = useGameStore((s) => s.showHelp);
  const toggleHelp = useGameStore((s) => s.toggleHelp);

  return (
    <motion.header
      className="hud"
      initial={{ opacity: 0, y: -20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.6 }}
    >
      <div className="hud-brand">
        <span className="hud-role">{t.header.role}</span>
        <strong className="hud-name">{t.header.name}</strong>
      </div>

      <nav className="hud-actions">
        <FastTravel t={t} />
        <a className="hud-btn" href={`${BASE_PATH}/Juan Manuel Calderon.pdf`} download="Juan Manuel Calderon.pdf">
          <Download size={16} />
          <span className="hud-btn-label">{t.header.downloadCV}</span>
        </a>
        <button className="hud-btn" onClick={toggleLanguage}>
          <Globe size={16} />
          {t.language.switch}
        </button>
        <button className="hud-btn" onClick={onClassic}>
          <LayoutList size={16} />
          <span className="hud-btn-label">{t.game.classic}</span>
        </button>
        <button
          className={`hud-btn hud-btn-icon ${showHelp ? "active" : ""}`}
          onClick={toggleHelp}
          aria-label={t.game.help}
          aria-pressed={showHelp}
        >
          <CircleHelp size={18} />
        </button>
      </nav>

      <AnimatePresence>
        {showHelp && (
          <motion.div
            className="hud-help"
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
          >
            <h3>{t.game.help}</h3>
            <ControlsList t={t.game} />
            <p className="hud-help-quest">{t.game.quest.help}</p>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.header>
  );
};

export default Hud;
