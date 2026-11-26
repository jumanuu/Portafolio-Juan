import { Sparkles } from "@react-three/drei";
import Alien from "./Alien";
import Building from "./Building";
import Ground from "./Ground";
import Hub from "./Hub";
import { Zones } from "./Zone";
import Props from "./props/Props";
import { city, MAP_HALF } from "../config/cityLayout";
import { useGameStore } from "../store/useGameStore";

const LOW_QUALITY_ALIENS = 14;

const City = () => {
  const lowQuality = useGameStore((s) => s.lowQuality);
  const aliens = lowQuality ? city.aliens.slice(0, LOW_QUALITY_ALIENS) : city.aliens;

  return (
    <>
      <ambientLight intensity={0.6} color="#6b5b9a" />
      <hemisphereLight args={["#4a2a8a", "#05030a", 0.9]} />
      <directionalLight position={[20, 40, 10]} intensity={1.2} color="#b8a8ff" />

      <Ground />
      {city.buildings.map((b) => (
        <Building key={b.id} data={b} />
      ))}
      {aliens.map((a) => (
        <Alien key={a.id} data={a} />
      ))}
      <Props />
      <Zones />
      <Hub />

      <Sparkles
        count={lowQuality ? 90 : 240}
        scale={[MAP_HALF * 2, 12, MAP_HALF * 2]}
        position={[0, 6, 0]}
        size={8}
        speed={0.25}
        opacity={0.8}
        color="#b88cff"
      />
    </>
  );
};

export default City;
