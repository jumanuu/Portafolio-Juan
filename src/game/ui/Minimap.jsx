import { useEffect, useRef } from "react";
import { useLanguage } from "../../context/LanguageContext";
import { translations } from "../../data/translations";
import { city, MAP_HALF } from "../config/cityLayout";
import { getZoneTitle, HUB, zones } from "../config/zones";
import { gameRefs, teleportTo } from "../store/useGameStore";

// El mapa se rota 45° para coincidir con la vista isométrica:
// en pantalla, "arriba" es (-x, -z) y "derecha" es (+x, -z).
const VIEW = MAP_HALF * Math.SQRT2 + 4;

const Minimap = () => {
  const { language } = useLanguage();
  const t = translations[language];
  const car = useRef(null);

  useEffect(() => {
    let frame;
    const update = () => {
      const rb = gameRefs.car;
      if (rb && car.current) {
        const p = rb.translation();
        const yaw = gameRefs.heading;
        const angle = (Math.atan2(Math.cos(yaw), Math.sin(yaw)) * 180) / Math.PI;
        car.current.setAttribute("transform", `translate(${p.x.toFixed(2)} ${p.z.toFixed(2)}) rotate(${angle.toFixed(1)})`);
      }
      frame = requestAnimationFrame(update);
    };
    frame = requestAnimationFrame(update);
    return () => cancelAnimationFrame(frame);
  }, []);

  const onKey = (e, position) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      teleportTo(position);
    }
  };

  return (
    <div className="minimap" aria-label={t.game.fastTravel}>
      <svg viewBox={`${-VIEW} ${-VIEW} ${VIEW * 2} ${VIEW * 2}`}>
        <g transform="rotate(45)">
          <rect
            x={-MAP_HALF}
            y={-MAP_HALF}
            width={MAP_HALF * 2}
            height={MAP_HALF * 2}
            className="minimap-ground"
          />
          {city.blocks
            .filter((b) => !b.plaza)
            .map((b) => (
              <rect
                key={`${b.cx}:${b.cz}`}
                x={b.x0}
                y={b.z0}
                width={b.x1 - b.x0}
                height={b.z1 - b.z0}
                className={b.kind === "park" ? "minimap-park" : "minimap-block"}
              />
            ))}
          <circle cx={HUB.position[0]} cy={HUB.position[1]} r={4.5} className="minimap-hub" />
          {zones.map((zone) => (
            <circle
              key={zone.id}
              cx={zone.position[0]}
              cy={zone.position[1]}
              r={9}
              fill={zone.color}
              stroke={zone.color}
              className="minimap-zone"
              role="button"
              tabIndex={0}
              aria-label={getZoneTitle(zone.id, t)}
              onClick={() => teleportTo(zone.position)}
              onKeyDown={(e) => onKey(e, zone.position)}
            >
              <title>{getZoneTitle(zone.id, t)}</title>
            </circle>
          ))}
          <g ref={car}>
            <polygon points="8,0 -5.5,-5 -3,0 -5.5,5" className="minimap-car" />
          </g>
        </g>
      </svg>
    </div>
  );
};

export default Minimap;
