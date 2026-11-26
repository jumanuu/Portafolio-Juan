import { useEffect } from "react";
// eslint-disable-next-line no-unused-vars
import { motion, AnimatePresence } from "framer-motion";
import { Download, X } from "lucide-react";
import About from "../../components/About";
import Experience from "../../components/Experience";
import FeedbackForm from "../../components/FeedbackForm";
import Footer from "../../components/Footer";
import GridProjects from "../../components/GridProjects";
import Socials from "../../components/socials";
import { useMediaQuery } from "./useMediaQuery";
import { useLanguage } from "../../context/LanguageContext";
import { projects } from "../../components/Projectsdata";
import { translations } from "../../data/translations";
import { getZoneKicker, getZoneTitle, zones } from "../config/zones";
import { useGameStore } from "../store/useGameStore";
import "../../styles/Projects.css";
import "../../styles/Socials.css";

const BASE_PATH = import.meta.env.DEV ? "" : "/Portafolio-Juan";

const ContactContent = ({ t }) => (
  <div className="zone-contact">
    <p className="zone-contact-text">{t.game.contactText}</p>
    <a className="zone-cta" href={`${BASE_PATH}/Juan Manuel Calderon.pdf`} download="Juan Manuel Calderon.pdf">
      <Download size={18} />
      {t.header.downloadCV}
    </a>
    <Socials />
    <FeedbackForm />
    <Footer />
  </div>
);

const ProjectsContent = ({ category }) => (
  <div className="projects-grid">
    {projects
      .filter((project) => project.category === category)
      .map((project) => (
        <GridProjects key={project.id} project={project} />
      ))}
  </div>
);

const ZoneContent = ({ zone, t }) => {
  switch (zone.panel) {
    case "about":
      return <About />;
    case "experience":
      return <Experience />;
    case "projects":
      return <ProjectsContent category={zone.category} />;
    default:
      return <ContactContent t={t} />;
  }
};

const ZonePanel = () => {
  const { language } = useLanguage();
  const t = translations[language];
  const activeZone = useGameStore((s) => s.activeZone);
  const dismissedZone = useGameStore((s) => s.dismissedZone);
  const dismissPanel = useGameStore((s) => s.dismissPanel);
  const reopenPanel = useGameStore((s) => s.reopenPanel);
  const isMobile = useMediaQuery("(max-width: 768px)");

  const index = zones.findIndex((z) => z.id === activeZone);
  const zone = zones[index];
  const open = Boolean(zone) && dismissedZone !== zone.id;

  useEffect(() => {
    if (!open) return;
    const onKey = (e) => {
      if (e.key === "Escape") dismissPanel();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, dismissPanel]);

  const hidden = isMobile ? { y: "100%", opacity: 0 } : { x: 60, opacity: 0 };

  return (
    <>
      <AnimatePresence mode="wait">
        {open && (
          <motion.aside
            key={zone.id}
            className="zone-panel"
            style={{ "--zone-color": zone.color }}
            initial={hidden}
            animate={{ x: 0, y: 0, opacity: 1 }}
            exit={hidden}
            transition={{ type: "spring", stiffness: 260, damping: 30 }}
            aria-label={getZoneTitle(zone.id, t)}
          >
            <header className="zone-panel-header">
              <div>
                <span className="zone-panel-kicker">{getZoneKicker(zone, index, t)}</span>
                <h2 className="zone-panel-title">{getZoneTitle(zone.id, t)}</h2>
              </div>
              <button className="zone-panel-close" onClick={dismissPanel} aria-label={t.game.close}>
                <X size={20} />
              </button>
            </header>
            <div className="zone-panel-body">
              <ZoneContent zone={zone} t={t} />
            </div>
          </motion.aside>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {zone && !open && (
          <motion.button
            key="reopen"
            className="zone-reopen"
            style={{ "--zone-color": zone.color }}
            onClick={reopenPanel}
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 20 }}
          >
            {t.game.open}: {getZoneTitle(zone.id, t)}
          </motion.button>
        )}
      </AnimatePresence>
    </>
  );
};

export default ZonePanel;
