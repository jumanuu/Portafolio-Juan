import { useEffect, useMemo, useRef } from "react";
import { Sparkles } from "@react-three/drei";
import Alien from "./Alien";
import BeachSet from "./BeachSet";
import Billboards from "./Billboards";
import Building from "./Building";
import Ground from "./Ground";
import Landmarks from "./Landmarks";
import SeaFloor from "./SeaFloor";
import SeaLife from "./SeaLife";
import Water from "./Water";
import { Zones } from "./Zone";
import Props from "./props/Props";
import Vegetation from "./props/Vegetation";
import MicroIsland from "../quest/MicroIsland";
import Pieces from "../quest/Pieces";
import { city, MAP_HALF } from "../config/cityLayout";
import { useGameStore } from "../store/useGameStore";

// En calidad baja: todos los de plaza, 6 de calle y la mitad de los de playa y animales
const lowQualityAliens = () => {
  let road = 0;
  return city.aliens.filter((a, i) => {
    if (a.kind === "critter" || a.mode === "rest") return i % 2 === 0;
    if (a.mode === "road") return road++ < 6;
    return true;
  });
};

// Luces de cada zona: noche neón en la isla, atardecer cálido con los dinosaurios.
// Siempre son las mismas 3 luces: solo cambian color e intensidad (sin recompilar shaders).
const LIGHTS = {
  island: { ambient: ["#6b5b9a", 0.6], sky: "#4a2a8a", ground: "#05030a", hemi: 0.9, sun: ["#b8a8ff", 1.2] },
  dino: { ambient: ["#ffd8b0", 0.6], sky: "#ffcf96", ground: "#3a4a24", hemi: 0.85, sun: ["#ffe6c2", 1.7] },
};

const AreaLights = () => {
  const area = useGameStore((s) => s.area);
  const ambient = useRef(null);
  const hemi = useRef(null);
  const sun = useRef(null);
  useEffect(() => {
    const l = LIGHTS[area] ?? LIGHTS.island;
    ambient.current.color.set(l.ambient[0]);
    ambient.current.intensity = l.ambient[1];
    hemi.current.color.set(l.sky);
    hemi.current.groundColor.set(l.ground);
    hemi.current.intensity = l.hemi;
    sun.current.color.set(l.sun[0]);
    sun.current.intensity = l.sun[1];
  }, [area]);
  return (
    <>
      <ambientLight ref={ambient} intensity={0.6} color="#6b5b9a" />
      <hemisphereLight ref={hemi} args={["#4a2a8a", "#05030a", 0.9]} />
      <directionalLight ref={sun} position={[20, 40, 10]} intensity={1.2} color="#b8a8ff" />
    </>
  );
};

const City = () => {
  const lowQuality = useGameStore((s) => s.lowQuality);
  const aliens = useMemo(() => (lowQuality ? lowQualityAliens() : city.aliens), [lowQuality]);
  // En la isla de los dinosaurios esta isla no se dibuja (las luces quedan fuera
  // del grupo para que el número de luces no cambie y no se recompilen los shaders)
  const visible = useGameStore((s) => s.area === "island");

  return (
    <>
      <AreaLights />

      <group visible={visible}>
        <Ground />
        <Water />
        <SeaFloor />
        <SeaLife />
        {city.buildings.map((b) => (
          <Building key={b.id} data={b} />
        ))}
        {aliens.map((a) => (
          <Alien key={a.id} data={a} />
        ))}
        <Props />
        <Vegetation />
        <BeachSet />
        <Billboards />
        <Landmarks />
        <Zones />
        <MicroIsland />
        <Pieces />

        <Sparkles
          count={lowQuality ? 90 : 260}
          scale={[MAP_HALF * 2, 12, MAP_HALF * 2]}
          position={[0, 6, 0]}
          size={8}
          speed={0.25}
          opacity={0.8}
          color="#b88cff"
        />
      </group>
    </>
  );
};

export default City;
