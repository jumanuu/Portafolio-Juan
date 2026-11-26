import { useEffect, useRef } from "react";
import { RotateCcw, Zap } from "lucide-react";
import { useLanguage } from "../../context/LanguageContext";
import { translations } from "../../data/translations";
import { gameRefs, IS_TOUCH, useGameStore } from "../store/useGameStore";

const RADIUS = 48;

// Joystick virtual: escribe en gameRefs.touch sin pasar por el estado de React
const Joystick = () => {
  const base = useRef(null);
  const knob = useRef(null);

  // Si el joystick desaparece (p. ej. se abre un panel) el coche no debe seguir acelerando
  useEffect(
    () => () => {
      Object.assign(gameRefs.touch, { x: 0, y: 0, active: false, boost: false });
    },
    []
  );

  const move = (e) => {
    const rect = base.current.getBoundingClientRect();
    let dx = e.clientX - (rect.left + rect.width / 2);
    let dy = e.clientY - (rect.top + rect.height / 2);
    const len = Math.hypot(dx, dy);
    if (len > RADIUS) {
      dx = (dx / len) * RADIUS;
      dy = (dy / len) * RADIUS;
    }
    knob.current.style.transform = `translate(${dx}px, ${dy}px)`;
    gameRefs.touch.x = dx / RADIUS;
    gameRefs.touch.y = -dy / RADIUS;
    gameRefs.touch.active = true;
  };

  const release = () => {
    knob.current.style.transform = "translate(0px, 0px)";
    gameRefs.touch.x = 0;
    gameRefs.touch.y = 0;
    gameRefs.touch.active = false;
  };

  return (
    <div
      ref={base}
      className="joystick"
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        move(e);
      }}
      onPointerMove={(e) => gameRefs.touch.active && move(e)}
      onPointerUp={release}
      onPointerCancel={release}
    >
      <div ref={knob} className="joystick-knob" />
    </div>
  );
};

const TouchControls = () => {
  const { language } = useLanguage();
  const t = translations[language].game;
  const started = useGameStore((s) => s.started);
  const panelOpen = useGameStore((s) => s.activeZone !== null && s.dismissedZone !== s.activeZone);

  if (!IS_TOUCH || !started || panelOpen) return null;

  const setBoost = (value) => () => {
    gameRefs.touch.boost = value;
  };

  return (
    <div className="touch-controls">
      <Joystick />
      <div className="touch-buttons">
        <button
          className="touch-btn"
          aria-label={t.controls.reset}
          onClick={() => {
            gameRefs.touch.reset = true;
          }}
        >
          <RotateCcw size={20} />
        </button>
        <button
          className="touch-btn touch-btn-boost"
          onPointerDown={setBoost(true)}
          onPointerUp={setBoost(false)}
          onPointerCancel={setBoost(false)}
          onPointerLeave={setBoost(false)}
        >
          <Zap size={20} />
          {t.turbo}
        </button>
      </div>
    </div>
  );
};

export default TouchControls;
