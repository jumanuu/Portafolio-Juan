import { useLayoutEffect, useMemo, useRef } from "react";
import { CylinderCollider, RigidBody } from "@react-three/rapier";
import { Color, CylinderGeometry, MeshBasicMaterial, MeshStandardMaterial, Object3D, SphereGeometry } from "three";
import Prop from "./Prop";
import { useTreeFall } from "./useTreeFall";
import { getGroundTexture } from "../groundTextures";
import { city } from "../../config/cityLayout";
import { groups } from "../../config/collisionGroups";
import { crashAt, useGameStore } from "../../store/useGameStore";

const TRUNK = new CylinderGeometry(0.1, 0.22, 1, 7);
const CANOPY = new SphereGeometry(1, 14, 10);
// Corteza en los troncos y hojas en las copas (la copa toma el color neón de
// cada árbol: la textura de hojas es gris y solo marca luces y sombras)
const BARK = getGroundTexture("bark", [2, 3]);
const TRUNK_MATERIAL = new MeshStandardMaterial({
  map: BARK,
  color: "#9a86b0",
  emissiveMap: BARK,
  emissive: "#6a5080",
  emissiveIntensity: 0.25,
  roughness: 0.9,
});
const CANOPY_MATERIAL = new MeshBasicMaterial({
  map: getGroundTexture("leaves", [2, 1]),
  color: "#ffffff",
  toneMapped: false,
  transparent: true,
  opacity: 0.92,
});

// Árboles alienígenas de los parques: troncos y copas en dos InstancedMesh,
// y todos los troncos como colliders de un único cuerpo fijo.
const Trees = () => {
  const trunks = useRef(null);
  const canopies = useRef(null);
  const trees = city.trees;
  // Con turbo se tumban; si no, a alta velocidad el coche sale despedido (crashAt)
  const hitTree = useTreeFall([trunks, canopies]);

  useLayoutEffect(() => {
    const dummy = new Object3D();
    const color = new Color();
    trees.forEach((t, i) => {
      dummy.position.set(t.x, t.height / 2, t.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, t.height, 1);
      dummy.updateMatrix();
      trunks.current.setMatrixAt(i, dummy.matrix);

      dummy.position.set(t.x, t.height + t.size * 0.45, t.z);
      dummy.scale.set(t.size, t.size * 0.62, t.size);
      dummy.updateMatrix();
      canopies.current.setMatrixAt(i, dummy.matrix);
      canopies.current.setColorAt(i, color.set(t.glow).multiplyScalar(1.15));
    });
    trunks.current.instanceMatrix.needsUpdate = true;
    canopies.current.instanceMatrix.needsUpdate = true;
    canopies.current.instanceColor.needsUpdate = true;
    trunks.current.computeBoundingSphere();
    canopies.current.computeBoundingSphere();
  }, [trees]);

  return (
    <>
      <RigidBody type="fixed" colliders={false}>
        {trees.map((t, i) => (
          <CylinderCollider
            key={i}
            args={[t.height / 2, 0.3]}
            position={[t.x, t.height / 2, t.z]}
            collisionGroups={groups.building}
            onCollisionEnter={(e) => hitTree(e, i, t.x, 0, t.z) || crashAt(t.x, t.z, e.other)}
          />
        ))}
      </RigidBody>
      <instancedMesh ref={trunks} args={[TRUNK, TRUNK_MATERIAL, trees.length]} />
      <instancedMesh ref={canopies} args={[CANOPY, CANOPY_MATERIAL, trees.length]} />
    </>
  );
};

const Props = () => {
  const lowQuality = useGameStore((s) => s.lowQuality);
  // En calidad baja se omite la mitad de los objetos (las paradas de bus siempre se ven)
  const props = useMemo(
    () => (lowQuality ? city.props.filter((p, i) => p.type === "busStop" || i % 2 === 0) : city.props),
    [lowQuality]
  );

  return (
    <>
      {props.map((p) => (
        <Prop key={p.id} data={p} />
      ))}
      <Trees />
    </>
  );
};

export default Props;
