import { useLanguage } from "../context/LanguageContext";
import { translations } from "../data/translations";
import "../styles/Resume.css";

const Skills = () => {
  const { language } = useLanguage();
  const t = translations[language].skills;

  return (
    <section>
      <h3>{t.title}</h3>
      <div className="skills-groups">
        {t.groups.map((group) => (
          <div className="skills-group" key={group.name}>
            <h4>{group.name}</h4>
            <ul className="skills-tags">
              {group.items.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </section>
  );
};

export default Skills;
