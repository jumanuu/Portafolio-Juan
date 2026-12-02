import { useEffect, useRef, useState } from "react";
import { AiFillGithub, AiFillLinkedin, AiOutlineMail } from "react-icons/ai";
import { useLanguage } from "../context/LanguageContext";
import { translations } from "../data/translations";

const EMAIL = "caldeonjuan28@gmail.com";
const COPIED_TIME = 2200;

// El correo abre el programa de correo (mailto, sin pestaña nueva: con
// target="_blank" muchos navegadores dejaban una pestaña vacía) y además copia
// la dirección, por si no hay ningún programa de correo configurado.
const Socials = () => {
  const { language } = useLanguage();
  const t = translations[language].socials;
  const [copied, setCopied] = useState(false);
  const timer = useRef(null);

  useEffect(() => () => clearTimeout(timer.current), []);

  const copyEmail = async () => {
    try {
      await navigator.clipboard?.writeText(EMAIL);
      setCopied(true);
      clearTimeout(timer.current);
      timer.current = setTimeout(() => setCopied(false), COPIED_TIME);
    } catch (error) {
      console.error("Error:", error);
    }
  };

  return (
    <div className="socials">
      <a href="https://github.com/jumanuu" target="_blank" rel="noopener noreferrer" aria-label={t.github} title={t.github}>
        <AiFillGithub />
      </a>
      <a
        href="https://www.linkedin.com/in/juan-calderon-b56242308/"
        target="_blank"
        rel="noopener noreferrer"
        aria-label={t.linkedin}
        title={t.linkedin}
      >
        <AiFillLinkedin />
      </a>
      <a href={`mailto:${EMAIL}`} onClick={copyEmail} aria-label={t.email} title={t.email}>
        <AiOutlineMail />
        {copied && (
          <span className="socials-copied" role="status">
            {t.emailCopied}
          </span>
        )}
      </a>
    </div>
  );
};

export default Socials;
