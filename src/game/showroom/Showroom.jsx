import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Billboard, MapControls, OrthographicCamera, Stats, Text } from "@react-three/drei";
import { CuboidCollider, Physics, RigidBody, useAfterPhysicsStep, useBeforePhysicsStep } from "@react-three/rapier";
import { Vector3 } from "three";
import ShowroomPanel from "./ShowroomPanel";
import BreakableBuilding from "../buildings/BreakableBuilding";
import CarModel from "../car/CarModel";
import Effects from "../effects/Effects";
import { DEFAULT_BREAKS } from "../buildings/archetypes";
import { groups } from "../config/collisionGroups";
import { orbitronFont } from "../config/fonts";
import { getNeonMaterial } from "../world/materials";
import { ARCHETYPES, BREAK_STYLES, COL_SPACING, RAM_SPEED, ROW_SPACING, SIZES } from "./showroomData";
import "@fontsource/orbitron/500.css";
import "@fontsource/orbitron/700.css";
import "../../styles/showroom.css";

const OFFSET = new Vector3(60, 60, 60);
const CENTER = new Vector3(COL_SPACING, 0, ((ARCHETYPES.length - 1) * ROW_SPACING) / 2);
const ROAD_START = -24;
const ROAD_END = COL_SPACING * (SIZES.length - 1) + 16;
// Dirección "izquierda" de la pantalla en el mundo, para la cámara en (+1, +1, +1)
const SCREEN_LEFT = new Vector3(-1, 0, 1).normalize();
const PANEL_WIDTH = 392;
const step = new Vector3();
const goalTarget = new Vector3();

const breakName = (key) => BREAK_STYLES.find((b) => b.key === key)?.name ?? key;

// Solo con ?debug: mide cuánto tarda cada paso de física (window.__physics)
const PhysicsTimer = () => {
  const start = useRef(0);
  useBeforePhysicsStep(() => {
    start.current = performance.now();
  });
  useAfterPhysicsStep((world) => {
    const stats = (window.__physics ??= { steps: 0, ms: 0, bodies: 0 });
    stats.steps += 1;
    stats.ms += performance.now() - start.current;
    stats.bodies = world.bodies.len();
  });
  return null;
};

// Cámara isométrica: arrastrar mueve, la rueda hace zoom. `goalRef` la lleva
// suavemente a la vista general o a una fila.
const ShowroomCamera = ({ goalRef }) => {
  const controls = useThree((s) => s.controls);

  useEffect(() => {
    if (!controls) return;
    const stop = () => {
      goalRef.current = null;
    };
    controls.addEventListener("start", stop);
    return () => controls.removeEventListener("start", stop);
  }, [controls, goalRef]);

  useFrame((state, rawDelta) => {
    const { camera, controls: activeControls, size } = state;
    const goal = goalRef.current;
    if (!goal || !activeControls) return;
    const k = 1 - Math.exp(-5 * Math.min(rawDelta, 0.1));
    const overview = goal.kind === "overview";
    // En escritorio el panel ocupa la izquierda: se centra en el espacio visible
    const panel = size.width > 768 ? PANEL_WIDTH : 0;
    const visible = size.width - panel;
    const zoom = overview ? Math.min(visible / 175, size.height / 125) : Math.min(visible / 96, size.height / 66);
    if (overview) goalTarget.copy(CENTER);
    else goalTarget.set(goal.target[0], goal.target[1], goal.target[2]);
    goalTarget.addScaledVector(SCREEN_LEFT, panel / 2 / zoom);
    step.copy(goalTarget).sub(activeControls.target).multiplyScalar(k);
    activeControls.target.add(step);
    camera.position.add(step);
    camera.zoom += (zoom - camera.zoom) * k;
    camera.updateProjectionMatrix();
    if (step.lengthSq() < 1e-5 && Math.abs(zoom - camera.zoom) < 0.02) goalRef.current = null;
  });

  return (
    <>
      <OrthographicCamera
        makeDefault
        position={[CENTER.x + OFFSET.x, OFFSET.y, CENTER.z + OFFSET.z]}
        zoom={6}
        near={1}
        far={800}
      />
      <MapControls makeDefault enableRotate={false} target={CENTER.toArray()} enableDamping dampingFactor={0.12} />
    </>
  );
};

// Coche que entra por -X y embiste el edificio
const RamCar = ({ ram, onHit, onDone }) => {
  const group = useRef(null);
  const model = useRef(null);
  const glow = useRef(null);
  const st = useRef({ t: 0, x: ram.startX, speed: RAM_SPEED, hit: false, after: 0, finished: false });

  useFrame((_, rawDelta) => {
    const s = st.current;
    const g = group.current;
    if (!g || s.finished) return;
    const dt = Math.min(rawDelta, 0.05);
    s.t += dt;
    if (s.t < ram.delay) return;
    g.visible = true;
    if (!s.hit) {
      s.x += s.speed * dt;
      if (s.x >= ram.hitX) {
        s.hit = true;
        onHit(ram);
      }
    } else {
      s.speed = Math.max(0, s.speed - 30 * dt);
      s.x += s.speed * dt;
      s.after += dt;
      if (s.after > 1) {
        s.finished = true;
        onDone(ram.id);
      }
    }
    g.position.x = s.x;
  });

  return (
    <group ref={group} position={[ram.startX, 0.18, ram.z]} rotation={[0, Math.PI / 2, 0]} visible={false}>
      <CarModel ref={model} glow={glow} light={false} />
    </group>
  );
};

const Floor = ({ buildings }) => (
  <>
    <RigidBody type="fixed" colliders={false}>
      <CuboidCollider
        args={[220, 0.5, 220]}
        position={[CENTER.x, -0.5, CENTER.z]}
        collisionGroups={groups.ground}
        friction={0.9}
      />
    </RigidBody>
    <mesh rotation-x={-Math.PI / 2} position={[CENTER.x, 0, CENTER.z]}>
      <planeGeometry args={[520, 520]} />
      <meshStandardMaterial color="#0b0912" roughness={0.9} metalness={0.15} />
    </mesh>
    {ARCHETYPES.map((a, i) => (
      <group key={a.type} position={[(ROAD_START + ROAD_END) / 2, 0, i * ROW_SPACING]}>
        <mesh position={[0, 0.02, 0]}>
          <boxGeometry args={[ROAD_END - ROAD_START, 0.02, 3]} />
          <meshStandardMaterial color="#15101f" roughness={0.9} />
        </mesh>
        <mesh position={[0, 0.04, 0]} material={getNeonMaterial("#00f0ff", 0.9)}>
          <boxGeometry args={[ROAD_END - ROAD_START, 0.02, 0.1]} />
        </mesh>
      </group>
    ))}
    {buildings.map((b) => (
      <mesh key={b.id} position={[b.x, 0.05, b.z]}>
        <boxGeometry args={[b.w + 3, 0.1, b.d + 3]} />
        <meshStandardMaterial color="#2a2142" roughness={0.8} metalness={0.1} />
      </mesh>
    ))}
  </>
);

// Coche aparcado junto a los carteles: decora y deja compilados sus shaders
// antes del primer embiste (evita un tirón la primera vez)
const ParkedCar = () => {
  const model = useRef(null);
  const glow = useRef(null);
  return (
    <group position={[ROAD_START - 4, 0.18, -ROW_SPACING * 0.75]} rotation={[0, Math.PI / 4, 0]}>
      <CarModel ref={model} glow={glow} light={false} />
    </group>
  );
};

const Labels = ({ styles }) => (
  <>
    {ARCHETYPES.map((a, i) => (
      <Billboard key={a.type} position={[ROAD_START - 4, 3, i * ROW_SPACING]}>
        <Text font={orbitronFont} fontSize={1.4} color={a.edge} anchorX="center" outlineWidth={0.05} outlineColor="#0b0710">
          {`${i + 1}. ${a.name}`}
        </Text>
        <Text font={orbitronFont} fontSize={0.75} color="#cfc7ff" anchorX="center" position={[0, -1.5, 0]}>
          {breakName(styles[a.type] ?? DEFAULT_BREAKS[a.type])}
        </Text>
      </Billboard>
    ))}
    {SIZES.map((s, j) => (
      <Billboard key={s.label} position={[j * COL_SPACING, 2, -ROW_SPACING * 0.75]}>
        <Text font={orbitronFont} fontSize={1.1} color="#f1eaff" anchorX="center" outlineWidth={0.04} outlineColor="#0b0710">
          {`${s.label.toUpperCase()} · ${s.h}`}
        </Text>
      </Billboard>
    ))}
  </>
);

const Showroom = () => {
  const debug = useMemo(() => new URLSearchParams(window.location.search).has("debug"), []);
  const buildings = useMemo(
    () =>
      ARCHETYPES.flatMap((a, i) =>
        SIZES.map((s, j) => ({
          id: `${a.type}-${j}`,
          archetype: a.type,
          x: j * COL_SPACING,
          z: i * ROW_SPACING,
          w: s.w,
          d: s.d,
          h: s.h,
          edge: a.edge,
          windows: a.windows,
          seed: 11 + i * 7 + j,
        }))
      ),
    []
  );
  const byId = useMemo(() => Object.fromEntries(buildings.map((b) => [b.id, b])), [buildings]);
  const handles = useRef({});
  const goalRef = useRef({ kind: "overview" });
  const [styles, setStyles] = useState({});
  const [rams, setRams] = useState([]);
  const [brokenCount, setBrokenCount] = useState(0);
  const [auto, setAuto] = useState(false);

  const ram = useCallback(
    (id, delay = 0) => {
      const handle = handles.current[id];
      const b = byId[id];
      if (!handle || !b || handle.isBroken()) return;
      setRams((list) =>
        list.some((r) => r.buildingId === id)
          ? list
          : [
              ...list,
              { id: `${id}:${Date.now()}`, buildingId: id, z: b.z, startX: b.x - 15, hitX: b.x - b.w / 2 - 1.9, delay },
            ]
      );
    },
    [byId]
  );

  const breakRow = useCallback(
    (type) => buildings.filter((b) => b.archetype === type).forEach((b, j) => ram(b.id, j * 0.15)),
    [buildings, ram]
  );
  // Escalonado para repartir el coste de crear ~500 piezas físicas
  const breakAll = useCallback(() => buildings.forEach((b, i) => ram(b.id, i * 0.06)), [buildings, ram]);

  const onHit = useCallback((r) => {
    handles.current[r.buildingId]?.breakNow({ x: RAM_SPEED, z: 0, speed: RAM_SPEED });
  }, []);
  const onDone = useCallback((id) => setRams((list) => list.filter((r) => r.id !== id)), []);
  const onBroken = useCallback(() => setBrokenCount((c) => c + 1), []);
  const onRebuilt = useCallback(() => setBrokenCount((c) => Math.max(0, c - 1)), []);

  useEffect(() => {
    if (!auto) return;
    let index = 0;
    const tick = () => {
      breakRow(ARCHETYPES[index % ARCHETYPES.length].type);
      index += 1;
    };
    tick();
    const id = setInterval(tick, 3000);
    return () => clearInterval(id);
  }, [auto, breakRow]);

  return (
    <div className="showroom-root">
      <Canvas className="showroom-canvas" dpr={[1, 1.75]} gl={{ antialias: true, powerPreference: "high-performance" }}>
        <color attach="background" args={["#0b0710"]} />
        <fog attach="fog" args={["#0b0710", 180, 340]} />
        <ShowroomCamera goalRef={goalRef} />
        <ambientLight intensity={0.6} color="#6b5b9a" />
        <hemisphereLight args={["#4a2a8a", "#05030a", 0.9]} />
        <directionalLight position={[20, 40, 10]} intensity={1.2} color="#b8a8ff" />
        <Suspense fallback={null}>
          <Physics gravity={[0, -25, 0]} debug={debug}>
            {debug && <PhysicsTimer />}
            <Floor buildings={buildings} />
            {buildings.map((b) => (
              <BreakableBuilding
                key={b.id}
                registryRef={handles}
                data={b}
                breakStyle={styles[b.archetype]}
                onBroken={onBroken}
                onRebuilt={onRebuilt}
                onSelect={ram}
              />
            ))}
          </Physics>
          {rams.map((r) => (
            <RamCar key={r.id} ram={r} onHit={onHit} onDone={onDone} />
          ))}
          <Labels styles={styles} />
          <ParkedCar />
          <Effects />
        </Suspense>
        {debug && <Stats />}
      </Canvas>

      <ShowroomPanel
        styles={styles}
        onStyle={(type, value) => setStyles((s) => ({ ...s, [type]: value }))}
        onBreakRow={breakRow}
        onFocusRow={(i) => {
          // Un poco a la izquierda del centro de la fila para que entre su cartel
          goalRef.current = { kind: "row", target: [COL_SPACING - 8, 0, i * ROW_SPACING] };
        }}
        onBreakAll={breakAll}
        auto={auto}
        onToggleAuto={() => setAuto((a) => !a)}
        onOverview={() => {
          goalRef.current = { kind: "overview" };
        }}
        brokenCount={brokenCount}
      />
    </div>
  );
};

export default Showroom;
