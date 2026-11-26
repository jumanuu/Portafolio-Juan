import { IS_TOUCH } from "../store/useGameStore";

const ControlsList = ({ t }) => {
  if (IS_TOUCH) return <p className="controls-touch">{t.controls.touch}</p>;
  return (
    <ul className="controls-list">
      <li>
        <span className="controls-keys">
          <kbd>W</kbd>
          <kbd>A</kbd>
          <kbd>S</kbd>
          <kbd>D</kbd>
          <span className="controls-or">/</span>
          <kbd>↑</kbd>
          <kbd>←</kbd>
          <kbd>↓</kbd>
          <kbd>→</kbd>
        </span>
        {t.controls.drive}
      </li>
      <li>
        <span className="controls-keys">
          <kbd>Shift</kbd>
        </span>
        {t.controls.boost}
      </li>
      <li>
        <span className="controls-keys">
          <kbd>{t.controls.spaceKey}</kbd>
        </span>
        {t.controls.brake}
      </li>
      <li>
        <span className="controls-keys">
          <kbd>R</kbd>
        </span>
        {t.controls.reset}
      </li>
      <li>
        <span className="controls-keys">
          <kbd>Esc</kbd>
        </span>
        {t.controls.close}
      </li>
    </ul>
  );
};

export default ControlsList;
