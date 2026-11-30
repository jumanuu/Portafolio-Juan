import { useLanguage } from "../context/LanguageContext";
import { translations } from "../data/translations";
import "../styles/Resume.css";

const Education = () => {
  const { language } = useLanguage();
  const t = translations[language].education;

  return (
    <section>
      <h3>{t.title}</h3>
      <div className="education-list">
        {t.items.map((item) => (
          <div className="education-item" key={item.title}>
            <h4>{item.title}</h4>
            <p>{item.detail}</p>
          </div>
        ))}
      </div>

      <div className="education-extra">
        <div>
          <h4>{t.coursesTitle}</h4>
          <ul className="skills-tags">
            {t.courses.map((course) => (
              <li key={course}>{course}</li>
            ))}
          </ul>
        </div>
        <div>
          <h4>{t.languagesTitle}</h4>
          <ul className="skills-tags">
            {t.languages.map((lang) => (
              <li key={lang}>{lang}</li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
};

export default Education;
