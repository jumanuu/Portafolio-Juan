import { DEFAULT_BREAKS } from "../buildings/archetypes";
import { ARCHETYPES, BREAK_STYLES } from "./showroomData";

const ShowroomPanel = ({ styles, onStyle, onBreakRow, onFocusRow, onBreakAll, auto, onToggleAuto, onOverview, brokenCount }) => (
  <aside className="showroom-panel">
    <header>
      <span className="showroom-kicker">Sala de muestras</span>
      <h1>Edificios</h1>
      <p>
        Haz clic en un edificio o usa <strong>Romper</strong>: un coche lo embiste. Arrastra para moverte y usa la rueda
        para hacer zoom. Cada edificio se rearma solo en unos 6 s.
      </p>
    </header>

    <div className="showroom-actions">
      <button onClick={onBreakAll}>Romper todo</button>
      <button className={auto ? "active" : ""} onClick={onToggleAuto} aria-pressed={auto}>
        Auto
      </button>
      <button onClick={onOverview}>Vista general</button>
    </div>
    <p className="showroom-status" data-broken={brokenCount}>
      Rotos ahora: {brokenCount}
    </p>

    <ol className="showroom-list">
      {ARCHETYPES.map((a, i) => (
        <li key={a.type} style={{ "--accent": a.edge }}>
          <div className="showroom-row-head">
            <strong>
              {i + 1}. {a.name}
            </strong>
            <span>{a.description}</span>
          </div>
          <div className="showroom-row-controls">
            <select
              value={styles[a.type] ?? DEFAULT_BREAKS[a.type]}
              onChange={(e) => onStyle(a.type, e.target.value)}
              aria-label={`Ruptura de ${a.name}`}
            >
              {BREAK_STYLES.map((b) => (
                <option key={b.key} value={b.key}>
                  {b.name}
                </option>
              ))}
            </select>
            <button onClick={() => onBreakRow(a.type)}>Romper</button>
            <button onClick={() => onFocusRow(i)}>Ver</button>
          </div>
        </li>
      ))}
    </ol>

    <a className="showroom-back" href={import.meta.env.BASE_URL}>
      ← Volver al portafolio
    </a>
  </aside>
);

export default ShowroomPanel;
