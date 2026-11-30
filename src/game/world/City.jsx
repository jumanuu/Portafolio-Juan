import { useMemo } from "react";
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

const City = () => {
  const lowQuality = useGameStore((s) => s.lowQuality);
  const aliens = useMemo(() => (lowQuality ? lowQualityAliens() : city.aliens), [lowQuality]);
  // En la planicie blanca la isla no se dibuja (las luces quedan fuera del grupo
  // para que el número de luces no cambie y no se recompilen los shaders)
  const visible = useGameStore((s) => s.area === "island");

  return (
    <>
      <ambientLight intensity={0.6} color="#6b5b9a" />
      <hemisphereLight args={["#4a2a8a", "#05030a", 0.9]} />
      <directionalLight position={[20, 40, 10]} intensity={1.2} color="#b8a8ff" />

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
