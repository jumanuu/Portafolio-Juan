import { memo, useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { BoxGeometry, BufferGeometry, Float32BufferAttribute, Object3D } from "three";
import { seededRandom } from "../archetypes";
import { resolveMaterial } from "../buildingMaterials";
import { clamp01, REBUILD_AFTER, REBUILD_TIME } from "../timing";
import { getEdgeMaterial, getNeonMaterial } from "../../world/materials";

const VOXELS = 90;
const VOXEL_GEOMETRY = new BoxGeometry(1, 1, 1);
const GLITCH_TIME = 0.45;
const dummy = new Object3D();

const rnd = (a = 1) => (Math.random() - 0.5) * 2 * a;

const PartGroup = ({ part, index, position, spec, groupsRef }) => {
  const group = useRef(null);
  useEffect(() => {
    const list = groupsRef.current;
    list[index] = group.current;
    return () => {
      list[index] = null;
    };
  }, [groupsRef, index]);
  return (
    <group ref={group} position={position} quaternion={part.quaternion}>
      <mesh geometry={part.geometry} material={resolveMaterial(part.material, spec)} />
      {part.extras.map((e, k) => (
        <mesh key={k} geometry={e.geometry} material={resolveMaterial(e.material, spec)} />
      ))}
    </group>
  );
};

const MemoPartGroup = memo(PartGroup);

// Desintegración holográfica (sin física): el edificio parpadea, se deshace en
// vóxeles que suben y se apagan, y se rearma con un anillo de escaneo.
const Dissolve = ({ spec, model, onRebuilt, canRebuild }) => {
  const { parts } = model;
  const groups = useRef([]);
  const voxels = useRef(null);
  const scan = useRef(null);
  const st = useRef({ t0: null, rebuilding: false, rt: 0, done: false });

  const homes = useMemo(() => parts.map((p) => [spec.x + p.position[0], p.position[1], spec.z + p.position[2]]), [parts, spec]);
  const voxelData = useMemo(() => {
    const rand = seededRandom((spec.seed ?? 1) * 31 + 7);
    return Array.from({ length: VOXELS }, () => {
      const y = rand() * spec.h;
      return {
        x: spec.x + (rand() - 0.5) * spec.w,
        y,
        z: spec.z + (rand() - 0.5) * spec.d,
        delay: GLITCH_TIME + (1 - y / spec.h) * 0.6 + rand() * 0.2,
        speed: 1.5 + rand() * 2.5,
        drift: (rand() - 0.5) * 1.2,
        life: 1.2 + rand() * 0.8,
        size: 0.2 + rand() * 0.25,
      };
    });
  }, [spec]);
  const scanGeometry = useMemo(() => {
    const hw = spec.w / 2 + 0.5;
    const hd = spec.d / 2 + 0.5;
    const g = new BufferGeometry();
    g.setAttribute("position", new Float32BufferAttribute([-hw, 0, -hd, hw, 0, -hd, hw, 0, hd, -hw, 0, hd], 3));
    return g;
  }, [spec.w, spec.d]);

  useEffect(() => () => scanGeometry.dispose(), [scanGeometry]);

  useLayoutEffect(() => {
    dummy.scale.setScalar(0);
    dummy.updateMatrix();
    for (let i = 0; i < VOXELS; i++) voxels.current.setMatrixAt(i, dummy.matrix);
    voxels.current.instanceMatrix.needsUpdate = true;
  }, []);

  useFrame((frame, rawDelta) => {
    const s = st.current;
    if (s.done) return;
    const now = frame.clock.elapsedTime;
    if (s.t0 === null) s.t0 = now;
    const t = now - s.t0;
    const dt = Math.min(rawDelta, 0.05);

    if (!s.rebuilding) {
      parts.forEach((p, i) => {
        const g = groups.current[i];
        if (!g) return;
        const [hx, hy, hz] = homes[i];
        if (t < GLITCH_TIME) {
          g.visible = Math.random() > 0.3;
          g.position.set(hx + rnd(0.35), hy, hz + rnd(0.35));
          return;
        }
        const k = clamp01((t - GLITCH_TIME - (1 - p.level) * 0.5) / 0.35);
        g.position.set(hx, hy, hz);
        g.visible = k < 1;
        g.scale.setScalar(Math.max(0.001, 1 - k));
      });
      voxelData.forEach((v, i) => {
        const age = t - v.delay;
        const alive = age > 0 && age < v.life;
        dummy.position.set(v.x + v.drift * Math.max(age, 0), v.y + v.speed * Math.max(age, 0), v.z);
        dummy.scale.setScalar(alive ? v.size * (1 - age / v.life) : 0);
        dummy.rotation.set(age * 2, age * 3, 0);
        dummy.updateMatrix();
        voxels.current.setMatrixAt(i, dummy.matrix);
      });
      voxels.current.instanceMatrix.needsUpdate = true;
      if (canRebuild ? canRebuild(t) : t > REBUILD_AFTER) {
        s.rebuilding = true;
        s.rt = 0;
        scan.current.visible = true;
      }
      return;
    }

    s.rt = Math.min(1, s.rt + dt / REBUILD_TIME);
    const scanY = s.rt * (spec.h + 1);
    scan.current.position.y = scanY;
    parts.forEach((p, i) => {
      const g = groups.current[i];
      if (!g) return;
      const k = clamp01((scanY - p.position[1] + 0.6) / 1.2);
      g.visible = k > 0;
      g.scale.setScalar(Math.max(0.001, 0.7 + 0.3 * k));
    });
    if (s.rt >= 1) {
      s.done = true;
      scan.current.visible = false;
      onRebuilt();
    }
  });

  return (
    <>
      {parts.map((p, i) => (
        <MemoPartGroup key={i} part={p} index={i} position={homes[i]} spec={spec} groupsRef={groups} />
      ))}
      <instancedMesh ref={voxels} args={[VOXEL_GEOMETRY, getNeonMaterial(spec.edge, 2.2), VOXELS]} frustumCulled={false} />
      <lineLoop
        ref={scan}
        visible={false}
        position={[spec.x, 0, spec.z]}
        geometry={scanGeometry}
        material={getEdgeMaterial(spec.edge, 3)}
      />
    </>
  );
};

export default Dissolve;
