import { memo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { CylinderCollider, RigidBody } from "@react-three/rapier";
import { groups } from "../config/collisionGroups";
import { PIECES } from "../config/quest";
import { useGameStore } from "../store/useGameStore";
import { Beam, Pedestal, PieceModel } from "./pieceModels";
import { collectPiece } from "./questLogic";

const ABSORB_TIME = 0.6;

// Una pieza sobre su pedestal: flota, gira y se recoge al pasar con el coche.
// Al recogerla sube y se encoge; el pedestal queda vacío.
const Piece = memo(({ piece }) => {
  const collected = useGameStore((s) => s.pieces.includes(piece.id));
  const model = useRef(null);
  const absorb = useRef(0);

  useFrame((state, delta) => {
    const m = model.current;
    if (!m) return;
    const t = state.clock.elapsedTime;
    if (collected) {
      absorb.current = Math.min(ABSORB_TIME, absorb.current + Math.min(delta, 0.1));
      const k = absorb.current / ABSORB_TIME;
      m.position.y = piece.y + k * 2.5;
      m.scale.setScalar(Math.max(0.001, 1 - k));
      m.visible = k < 1;
      return;
    }
    m.position.y = piece.y + Math.sin(t * 1.6 + piece.x) * 0.12;
    m.rotation.y = t * 0.5;
  });

  return (
    <group position={[piece.x, 0, piece.z]}>
      <Pedestal glyph={piece.glyph} color={piece.color} position={[0, piece.base, 0]} />
      <PieceModel ref={model} id={piece.id} position={[0, piece.y, 0]} />
      {!collected && (
        <>
          <Beam color={piece.color} position={[0, piece.base, 0]} />
          <RigidBody type="fixed" colliders={false}>
            <CylinderCollider
              sensor
              args={[1.4, 1.8]}
              position={[0, piece.y - 0.4, 0]}
              collisionGroups={groups.sensor}
              onIntersectionEnter={({ other }) => collectPiece(piece.id, other)}
            />
          </RigidBody>
        </>
      )}
    </group>
  );
});
Piece.displayName = "Piece";

// Las 5 piezas de la misión repartidas por el mapa (config/quest.js)
const Pieces = () => PIECES.map((piece) => <Piece key={piece.id} piece={piece} />);

export default Pieces;
