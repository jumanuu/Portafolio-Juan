import { useEffect, useRef, useState } from "react";
// eslint-disable-next-line no-unused-vars
import { AnimatePresence, motion } from "framer-motion";
import { useLanguage } from "../../context/LanguageContext";
import { translations } from "../../data/translations";
import { PIECES, TIDE_RINGS } from "../config/quest";
import { GLYPH_PATHS } from "../quest/glyphs";
import { useGameStore } from "../store/useGameStore";

const TOAST_TIME = 3200;

const format = (text, params) => text.replace(/\{(\w+)\}/g, (_, key) => params[key] ?? "");

// Pista según el estado de la misión
const hintKey = (area, portal, count, retry) => {
  if (area === "dino") return "dino";
  if (portal === "on") return "on";
  if (portal === "charged") return "charged";
  if (portal === "charging") return "charging";
  if (portal === "installed") return retry ? "retry" : null;
  return count === PIECES.length ? "portal" : "find";
};

// Cuenta atrás de la carga: se escribe con requestAnimationFrame, sin renders por frame
const Countdown = ({ endsAt }) => {
  const label = useRef(null);
  useEffect(() => {
    let frame;
    const update = () => {
      const left = Math.max(0, (endsAt - performance.now()) / 1000);
      if (label.current) label.current.textContent = `${Math.ceil(left)} s`;
      frame = requestAnimationFrame(update);
    };
    frame = requestAnimationFrame(update);
    return () => cancelAnimationFrame(frame);
  }, [endsAt]);
  return <span ref={label} className="quest-timer" />;
};

// Contador de piezas, pista de la misión, avisos y el fundido del portal
const QuestHud = () => {
  const { language } = useLanguage();
  const t = translations[language].game.quest;
  const started = useGameStore((s) => s.started);
  const pieces = useGameStore((s) => s.pieces);
  const portal = useGameStore((s) => s.portal);
  const ringsDone = useGameStore((s) => s.ringsDone.length);
  const chargeEndsAt = useGameStore((s) => s.chargeEndsAt);
  const area = useGameStore((s) => s.area);
  const toast = useGameStore((s) => s.toast);
  const travelFlash = useGameStore((s) => s.travelFlash);
  const biteFlash = useGameStore((s) => s.biteFlash);
  const abyssFlash = useGameStore((s) => s.abyssFlash);
  const [hiddenToast, setHiddenToast] = useState(null);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setHiddenToast(toast.id), TOAST_TIME);
    return () => clearTimeout(timer);
  }, [toast]);

  if (!started) return null;
  const key = hintKey(area, portal, pieces.length, chargeEndsAt > 0);
  const showToast = toast && toast.id !== hiddenToast;
  const toastText = showToast
    ? format(t.toasts[toast.key], { ...toast.params, piece: t.pieces[toast.params.id] ?? "" })
    : "";

  return (
    <>
      <div className="quest-tracker" aria-label={t.title}>
        <div className="quest-slots">
          {PIECES.map((p) => {
            const have = pieces.includes(p.id);
            return (
              <svg
                key={p.id}
                viewBox="0 0 24 24"
                className={`quest-slot ${have ? "have" : ""}`}
                style={{ "--piece-color": p.color }}
                role="img"
                aria-label={`${t.pieces[p.id]}${have ? " ✓" : ""}`}
              >
                <title>{t.pieces[p.id]}</title>
                <path d={GLYPH_PATHS[p.glyph]} />
              </svg>
            );
          })}
          <span className="quest-count">
            {portal === "charging" ? `${t.rings} ${ringsDone}/${TIDE_RINGS.length}` : `${pieces.length}/${PIECES.length}`}
          </span>
          {portal === "charging" && <Countdown endsAt={chargeEndsAt} />}
        </div>
        {key && <p className="quest-hint">{t.hints[key]}</p>}
      </div>

      <AnimatePresence>
        {showToast && (
          <motion.div
            key={toast.id}
            className="quest-toast"
            role="status"
            initial={{ opacity: 0, y: -12, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.25 }}
          >
            {toastText}
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {travelFlash > 0 && (
          <motion.div
            key={travelFlash}
            className="quest-flash"
            initial={{ opacity: 0 }}
            animate={{ opacity: [0, 1, 1, 0] }}
            transition={{ duration: 1, times: [0, 0.3, 0.45, 1] }}
          />
        )}
      </AnimatePresence>

      {/* Mordida del T-Rex: destello rojo */}
      <AnimatePresence>
        {biteFlash > 0 && (
          <motion.div
            key={biteFlash}
            className="quest-flash bite"
            initial={{ opacity: 0 }}
            animate={{ opacity: [0, 0.6, 0] }}
            transition={{ duration: 0.55, times: [0, 0.2, 1] }}
          />
        )}
      </AnimatePresence>

      {/* Kraken: fundido a oscuro mientras arrastra el coche al fondo; se aclara en la playa */}
      <AnimatePresence>
        {abyssFlash > 0 && (
          <motion.div
            key={abyssFlash}
            className="quest-flash abyss"
            initial={{ opacity: 0 }}
            animate={{ opacity: [0, 0.35, 1, 1, 0] }}
            transition={{ duration: 4.4, times: [0, 0.15, 0.72, 0.82, 1] }}
          />
        )}
      </AnimatePresence>
    </>
  );
};

export default QuestHud;
