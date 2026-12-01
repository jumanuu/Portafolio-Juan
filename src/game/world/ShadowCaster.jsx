import { useLayoutEffect, useRef } from "react";

// Hace que sus mallas opacas proyecten la sombra dinámica (la del sol que sigue
// al coche). Las transparentes (halos, cristales) no: saldrían como manchas cuadradas.
const ShadowCaster = ({ children }) => {
  const group = useRef(null);
  useLayoutEffect(() => {
    group.current?.traverse((o) => {
      if (o.isMesh && !o.material?.transparent) o.castShadow = true;
    });
  }, []);
  return <group ref={group}>{children}</group>;
};

export default ShadowCaster;
