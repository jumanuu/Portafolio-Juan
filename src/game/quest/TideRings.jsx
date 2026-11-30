import { memo, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { BallCollider, RigidBody } from "@react-three/rapier";
import { AdditiveBlending, Color, DoubleSide, MeshBasicMaterial, TorusGeometry } from "three";
import { groups } from "../config/collisionGroups";
import { WATER_LEVEL } from "../config/islandShape";
import { RING_RADIUS, TIDE_RINGS } from "../config/quest";
import { useGameStore } from "../store/useGameStore";
import { Beam } from "./pieceModels";
import { checkChargeTimeout, passRing } from "./questLogic";

// Anillos de la carga de marea: aparecen bajo el agua alrededor de la micro isla
// mientras el portal se carga. Cada uno tiene un haz sobre el agua para verlo de lejos.

const RING = new TorusGeometry(RING_RADIUS, 0.13, 8, 56);
const PENDING = new Color("#3ad8ff");
const DONE = new Color("#d8fff4");

const TideRing = memo(({ ring, done }) => {
  const mesh = useRef(null);
  const material = useMemo(
    () =>
      new MeshBasicMaterial({
        color: PENDING.clone(),
        transparent: true,
        blending: AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
        side: DoubleSide,
        forceSinglePass: true,
      }),
    []
  );

  useFrame((state) => {
    const m = mesh.current;
    if (!m) return;
    const t = state.clock.elapsedTime;
    if (done) {
      m.material.color.copy(DONE).multiplyScalar(1.4);
      m.material.opacity = 0.35;
    } else {
      m.material.color.copy(PENDING).multiplyScalar(2.2 + Math.sin(t * 5 + ring.index) * 0.6);
      m.material.opacity = 1;
    }
    m.rotation.z = t * (done ? 0.2 : 0.9);
  });

  return (
    <group position={[ring.x, ring.y, ring.z]} rotation={[0, ring.yaw, 0]}>
      <mesh ref={mesh} geometry={RING} material={material} />
      {!done && (
        <>
          <Beam color="#3ad8ff" position={[0, WATER_LEVEL - ring.y, 0]} scale={[1, 0.25, 1]} />
          <RigidBody type="fixed" colliders={false}>
            <BallCollider
              sensor
              args={[RING_RADIUS - 0.3]}
              collisionGroups={groups.sensor}
              onIntersectionEnter={({ other }) => passRing(ring.index, other)}
            />
          </RigidBody>
        </>
      )}
    </group>
  );
});
TideRing.displayName = "TideRing";

const TideRings = () => {
  const charging = useGameStore((s) => s.portal === "charging");
  const ringsDone = useGameStore((s) => s.ringsDone);

  useFrame(() => {
    if (charging) checkChargeTimeout();
  });

  if (!charging) return null;
  return TIDE_RINGS.map((ring) => <TideRing key={ring.index} ring={ring} done={ringsDone.includes(ring.index)} />);
};

export default TideRings;
