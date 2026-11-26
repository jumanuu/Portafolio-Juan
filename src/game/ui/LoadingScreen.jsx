import { useLanguage } from "../../context/LanguageContext";
import { translations } from "../../data/translations";

// Se muestra mientras se descarga el chunk del juego (three.js + Rapier)
const LoadingScreen = () => {
  const { language } = useLanguage();
  const t = translations[language].game;
  return (
    <div className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-5 bg-[#0b0710] text-text-light">
      <div className="h-14 w-14 animate-spin rounded-full border-4 border-primary/20 border-t-primary shadow-[0_0_30px_rgba(184,140,255,0.5)]" />
      <p className="text-sm tracking-[0.3em] text-text-muted uppercase">{t.loading}</p>
    </div>
  );
};

export default LoadingScreen;
