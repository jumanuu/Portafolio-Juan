import { useLanguage } from "../context/LanguageContext";
import { translations } from "../data/translations";
import "../styles/Experience.css";

const ENTRIES = ["megaguay", "freelance"];

// `only` muestra una sola entrada (lo usan los paneles del modo juego)
const Experience = ({ only }) => {
  const { language } = useLanguage();
  const t = translations[language].experience;
  const entries = only ? [only] : ENTRIES;

  return (
    <section>
      <h3>{t.title}</h3>

      {entries.map((key) => {
        const entry = t[key];
        return (
          <div className="experience" key={key}>
            <div className="experience-head">
              <h4>{entry.title}</h4>
              <span className="experience-period">{entry.period}</span>
            </div>
            <p className="experience-role">{entry.role}</p>
            <ul className="experience-points">
              {entry.points.map((point) => (
                <li key={point}>{point}</li>
              ))}
            </ul>
          </div>
        );
      })}
    </section>
  );
};

export default Experience;
