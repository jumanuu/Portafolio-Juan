import { useEffect, useRef, useState } from "react";
// eslint-disable-next-line no-unused-vars
import { motion, AnimatePresence } from "framer-motion";
import { Navigation } from "lucide-react";
import { CAR_SPAWN } from "../config/cityLayout";
import { getZoneTitle, HUB, zones } from "../config/zones";
import { teleportTo } from "../store/useGameStore";

const DESTINATIONS = [{ id: HUB.id, color: "#f1eaff", position: [CAR_SPAWN.x, CAR_SPAWN.z] }, ...zones];

const FastTravel = ({ t }) => {
  const [open, setOpen] = useState(false);
  const root = useRef(null);

  useEffect(() => {
    if (!open) return;
    const close = (e) => {
      if (!root.current?.contains(e.target)) setOpen(false);
    };
    window.addEventListener("pointerdown", close);
    return () => window.removeEventListener("pointerdown", close);
  }, [open]);

  const travel = (position) => {
    teleportTo(position);
    setOpen(false);
  };

  return (
    <div className="fast-travel" ref={root}>
      <button className="hud-btn" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
        <Navigation size={16} />
        <span className="hud-btn-label">{t.game.fastTravel}</span>
      </button>
      <AnimatePresence>
        {open && (
          <motion.ul
            className="fast-travel-list"
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.18 }}
          >
            {DESTINATIONS.map((d) => (
              <li key={d.id}>
                <button onClick={() => travel(d.position)}>
                  <span className="fast-travel-dot" style={{ background: d.color, boxShadow: `0 0 10px ${d.color}` }} />
                  {getZoneTitle(d.id, t)}
                </button>
              </li>
            ))}
          </motion.ul>
        )}
      </AnimatePresence>
    </div>
  );
};

export default FastTravel;
