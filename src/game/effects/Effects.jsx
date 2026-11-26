import { Bloom, EffectComposer, Vignette } from "@react-three/postprocessing";
import { useGameStore } from "../store/useGameStore";

// Bloom para el neón. Se desactiva en calidad baja o si el FPS cae.
const Effects = () => {
  const bloom = useGameStore((s) => s.bloom);
  if (!bloom) return null;
  return (
    <EffectComposer multisampling={4}>
      <Bloom mipmapBlur luminanceThreshold={1} luminanceSmoothing={0.3} intensity={0.85} radius={0.7} />
      <Vignette offset={0.3} darkness={0.55} />
    </EffectComposer>
  );
};

export default Effects;
