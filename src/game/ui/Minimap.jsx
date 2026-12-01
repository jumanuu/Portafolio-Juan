import { useEffect, useRef } from "react";
import { useLanguage } from "../../context/LanguageContext";
import { translations } from "../../data/translations";
import { city, MAP_HALF } from "../config/cityLayout";
import {
  LAND_OUTLINE,
  MICRO_LAND_OUTLINE,
  MICRO_SHORE_OUTLINE,
  MOAT_INNER,
  MOAT_OUTER,
  ROADS,
  SHORE_OUTLINE,
  SKILLS_CENTER,
} from "../config/islandShape";
import {
  DINO_CENTER,
  DINO_LAND_OUTLINE,
  DINO_PORTAL,
  DINO_SHORE_OUTLINE,
  KRAKEN,
  SPUR,
  TRAIL,
  TREXES,
  VOLCANO,
} from "../config/dinoIsland";
import { PIECES, PORTAL_POS, TIDE_RINGS } from "../config/quest";
import { getZoneTitle, zones } from "../config/zones";
import { gameRefs, teleportTo, useGameStore } from "../store/useGameStore";

// El mapa se rota 45° para coincidir con la vista isométrica:
// en pantalla, "arriba" es (-x, -z) y "derecha" es (+x, -z).
const VIEW = MAP_HALF + 4;

const toPoints = (pts) => pts.map(([x, z]) => `${x.toFixed(1)},${z.toFixed(1)}`).join(" ");
const SHORE = toPoints(SHORE_OUTLINE);
const LAND = toPoints(LAND_OUTLINE);
const MICRO_SHORE = toPoints(MICRO_SHORE_OUTLINE);
const MICRO_LAND = toPoints(MICRO_LAND_OUTLINE);
const DINO_VIEW = 232; // la isla y el mar hasta la fosa del kraken
const DINO_MARK = DINO_VIEW / 132; // marcadores más grandes: el mapa abarca más
const DINO_SHORE = toPoints(DINO_SHORE_OUTLINE);
const DINO_LAND = toPoints(DINO_LAND_OUTLINE);
const DINO_TRAIL = toPoints(TRAIL);
const DINO_SPUR = toPoints(SPUR);
const ROAD_LINES = ROADS.map((road) => ({
  id: road.id,
  closed: road.closed,
  points: toPoints(road.points.filter((_, i) => i % 3 === 0 || i === road.points.length - 1)),
}));

const Minimap = () => {
  const { language } = useLanguage();
  const t = translations[language];
  const car = useRef(null);
  const trexes = useRef([]); // un círculo por T-Rex
  const area = useGameStore((s) => s.area);
  const allPieces = useGameStore((s) => s.pieces.length === PIECES.length);
  const charging = useGameStore((s) => s.portal === "charging");
  const ringsDone = useGameStore((s) => s.ringsDone);
  const portalOn = useGameStore((s) => s.portal === "on");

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
      gameRefs.dino.trexes.forEach((rex, i) => {
        const el = trexes.current[i];
        if (!rex || !el) return;
        el.setAttribute("cx", rex.x.toFixed(1));
        el.setAttribute("cy", rex.z.toFixed(1));
        el.classList.toggle("chasing", rex.chasing);
      });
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

  const carMarker = (scale = 1) => (
    <g ref={car}>
      <polygon points="8,0 -5.5,-5 -3,0 -5.5,5" className="minimap-car" transform={scale === 1 ? undefined : `scale(${scale})`} />
    </g>
  );

  // En la isla de los dinosaurios: la isla, el sendero, el volcán, el portal de
  // vuelta, el T-Rex (rojo) y el coche
  if (area === "dino") {
    return (
      <div className="minimap minimap-dino" aria-label={t.game.quest.hints.dino}>
        <svg viewBox={`${-DINO_VIEW} ${-DINO_VIEW} ${DINO_VIEW * 2} ${DINO_VIEW * 2}`}>
          <g transform={`rotate(45) translate(${-DINO_CENTER[0]} ${-DINO_CENTER[1]})`}>
            <polygon points={DINO_SHORE} className="minimap-sand" />
            <polygon points={DINO_LAND} className="minimap-dino-land" />
            <polygon points={DINO_TRAIL} className="minimap-trail" />
            <polyline points={DINO_SPUR} className="minimap-trail" />
            <circle cx={VOLCANO.center[0]} cy={VOLCANO.center[1]} r={VOLCANO.radius} className="minimap-volcano" />
            <circle cx={VOLCANO.center[0]} cy={VOLCANO.center[1]} r={VOLCANO.crater} className="minimap-lava" />
            <circle cx={KRAKEN.center[0]} cy={KRAKEN.center[1]} r={KRAKEN.radius} className="minimap-kraken" />
            <circle cx={DINO_PORTAL[0]} cy={DINO_PORTAL[1]} r={6 * DINO_MARK} className="minimap-portal on" />
            {TREXES.map((d) => (
              <circle
                key={d.id}
                ref={(el) => {
                  trexes.current[d.id] = el;
                }}
                cx={TRAIL[d.startIdx][0]}
                cy={TRAIL[d.startIdx][1]}
                r={5 * DINO_MARK}
                className="minimap-trex"
              />
            ))}
            {carMarker(DINO_MARK)}
          </g>
        </svg>
      </div>
    );
  }

  return (
    <div className="minimap" aria-label={t.game.fastTravel}>
      <svg viewBox={`${-VIEW} ${-VIEW} ${VIEW * 2} ${VIEW * 2}`}>
        <g transform="rotate(45)">
          <polygon points={SHORE} className="minimap-sand" />
          <polygon points={LAND} className="minimap-ground" />
          <polygon points={MICRO_SHORE} className="minimap-sand" />
          <polygon points={MICRO_LAND} className="minimap-ground" />
          <line
            x1={city.pier.x}
            y1={city.pier.z}
            x2={city.pier.x + Math.sin(city.pier.yaw) * city.pier.length}
            y2={city.pier.z + Math.cos(city.pier.yaw) * city.pier.length}
            className="minimap-pier"
          />
          <circle
            cx={SKILLS_CENTER[0]}
            cy={SKILLS_CENTER[1]}
            r={(MOAT_INNER + MOAT_OUTER) / 2}
            strokeWidth={MOAT_OUTER - MOAT_INNER}
            className="minimap-moat"
          />
          {city.greenPatches.map((p) => (
            <circle key={p.center.join()} cx={p.center[0]} cy={p.center[1]} r={p.radius} className="minimap-park" />
          ))}
          {city.buildings.map((b) => (
            <rect key={b.id} x={b.x - b.w / 2} y={b.z - b.d / 2} width={b.w} height={b.d} className="minimap-block" />
          ))}
          {ROAD_LINES.map((road) =>
            road.closed ? (
              <polygon key={road.id} points={road.points} className="minimap-road" />
            ) : (
              <polyline key={road.id} points={road.points} className="minimap-road" />
            )
          )}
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
          {/* Portal de la micro isla: late cuando ya se tienen las 5 piezas */}
          <circle
            cx={PORTAL_POS[0]}
            cy={PORTAL_POS[2]}
            r={6}
            className={`minimap-portal ${portalOn ? "on" : allPieces ? "ready" : ""}`}
          />
          {charging &&
            TIDE_RINGS.map((r) => (
              <circle
                key={r.index}
                cx={r.x}
                cy={r.z}
                r={3.5}
                className={`minimap-ring ${ringsDone.includes(r.index) ? "done" : ""}`}
              />
            ))}
          {carMarker()}
        </g>
      </svg>
    </div>
  );
};

export default Minimap;
