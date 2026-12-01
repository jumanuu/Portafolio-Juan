import { memo, useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState } from "react";
import { CuboidCollider, RigidBody } from "@react-three/rapier";
import BrokenParts from "./breaks/BrokenParts";
import Dissolve from "./breaks/Dissolve";
import { buildArchetype, buildIntact, disposeArchetype } from "./archetypes";
import { resolveMaterial } from "./buildingMaterials";
import { groups } from "../config/collisionGroups";
import { groundAOVariant } from "../world/bakedShade";
import { getEdgeMaterial } from "../world/materials";

// Oclusión de contacto en la base del edificio intacto (los escombros usan el material original)
const BUILDING_AO = { height: 3, min: 0.45 };

// Edificio con forma (ver archetypes.js) que se rompe con una de las 4 rupturas.
// data = { id, archetype, x, z, w, d, h, edge, windows, seed }
// API por ref (o por registryRef[id]): breakNow({ x, z, speed }) → true si se rompió · isBroken()
// onImpact(payload, api): se llama al chocar con el bloque sólido o al entrar en el sensor
// que rodea la base (solo existe si se pasa onImpact). canRebuild(segundos desde la rotura).
const SENSOR_MARGIN = 0.9;
const BreakableBuilding = ({ ref, registryRef, data, breakStyle, canRebuild, onBroken, onRebuilt, onSelect, onImpact }) => {
  const model = useMemo(() => buildArchetype(data.archetype, data), [data]);
  const intact = useMemo(() => buildIntact(model), [model]);
  const body = useRef(null);
  const brokenRef = useRef(false);
  const [broken, setBroken] = useState(null);
  const style = breakStyle ?? model.defaultBreak;

  useEffect(() => () => disposeArchetype(model), [model]);
  useEffect(
    () => () => {
      intact.meshes.forEach((m) => m.geometry.dispose());
      intact.edges?.dispose();
    },
    [intact]
  );

  const breakNow = useCallback(
    (impact) => {
      if (brokenRef.current) return false;
      brokenRef.current = true;
      // Sin collider intacto, el coche sigue de largo con su impulso
      body.current?.setEnabled(false);
      setBroken({ impact, style });
      onBroken?.(data.id);
      return true;
    },
    [style, onBroken, data.id]
  );

  const handleRebuilt = useCallback(() => {
    body.current?.setEnabled(true);
    brokenRef.current = false;
    setBroken(null);
    onRebuilt?.(data.id);
  }, [onRebuilt, data.id]);

  const api = useMemo(() => ({ breakNow, isBroken: () => brokenRef.current }), [breakNow]);
  useImperativeHandle(ref, () => api, [api]);
  const handleImpact = onImpact ? (payload) => onImpact(payload, api) : undefined;

  // Alternativa a la ref para listas largas: registro por id en un objeto compartido
  useEffect(() => {
    if (!registryRef) return;
    const registry = registryRef.current;
    registry[data.id] = api;
    return () => {
      delete registry[data.id];
    };
  }, [registryRef, api, data.id]);

  const handleClick = (e) => {
    if (e.delta > 6) return; // fue un arrastre de cámara, no un clic
    e.stopPropagation();
    onSelect(data.id);
  };

  return (
    <>
      <RigidBody ref={body} type="fixed" colliders={false} position={[data.x, 0, data.z]}>
        <CuboidCollider
          args={[data.w / 2, data.h / 2, data.d / 2]}
          position={[0, data.h / 2, 0]}
          collisionGroups={groups.building}
          onCollisionEnter={handleImpact}
        />
        {onImpact && (
          <CuboidCollider
            sensor
            args={[data.w / 2 + SENSOR_MARGIN, 1.5, data.d / 2 + SENSOR_MARGIN]}
            position={[0, 1.5, 0]}
            collisionGroups={groups.sensor}
            onIntersectionEnter={handleImpact}
          />
        )}
        <group visible={!broken} onClick={onSelect ? handleClick : undefined}>
          {intact.meshes.map((m) => (
            <mesh key={m.key} geometry={m.geometry} material={groundAOVariant(resolveMaterial(m.key, data), BUILDING_AO)} />
          ))}
          {intact.edges && <lineSegments geometry={intact.edges} material={getEdgeMaterial(data.edge)} />}
        </group>
      </RigidBody>
      {broken &&
        (broken.style === "dissolve" ? (
          <Dissolve spec={data} model={model} onRebuilt={handleRebuilt} canRebuild={canRebuild} />
        ) : (
          <BrokenParts
            spec={data}
            model={model}
            style={broken.style}
            impact={broken.impact}
            onRebuilt={handleRebuilt}
            canRebuild={canRebuild}
          />
        ))}
    </>
  );
};

export default memo(BreakableBuilding);
