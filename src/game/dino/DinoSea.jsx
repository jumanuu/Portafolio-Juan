import { useLayoutEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import {
  AdditiveBlending,
  CircleGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DodecahedronGeometry,
  DoubleSide,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Object3D,
  PlaneGeometry,
  SphereGeometry,
  TorusGeometry,
} from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { DINO_MAX_RADIUS, dinoSea, dinoSeaPoint } from "../config/dinoIsland";
import { useGameStore } from "../store/useGameStore";
import { withGroundAO } from "../world/bakedShade";
import { createSeaweedGeometry, withSideSway } from "../world/seaweed";
import { isDinoArea } from "./dinoLogic";
import { PlesioModel } from "./dinoModels";

// Mar de la isla de los dinosaurios: rocas, esponjas, abanicos de mar y bosques
// de algas gigantes en el fondo; bancos de peces, amonites y plesiosaurios que
// rodean la isla, y luces en la fosa del kraken. Sin física: el coche pasa entre ellos.

const { rocks, corals, kelp, seaweed, schools, ammonites, plesios, glows } = dinoSea;
const sway = { uTime: { value: 0 } };
const dummy = new Object3D();
const tint = new Color();

// --- Geometrías
const ROCK = new DodecahedronGeometry(1, 0);
const SPONGE = mergeGeometries(
  [
    [0, 0, 0.22, 1.1],
    [0.32, 0.12, 0.17, 0.75],
    [-0.22, -0.26, 0.15, 0.6],
  ].map(([x, z, r, h]) => {
    const g = new CylinderGeometry(r, r * 0.8, h, 8, 1, true);
    g.translate(x, h / 2, z);
    return g;
  })
);
const FAN = (() => {
  const disc = new CircleGeometry(0.9, 14, 0, Math.PI);
  disc.translate(0, 0.25, 0);
  const stem = new CylinderGeometry(0.04, 0.06, 0.3, 5);
  stem.translate(0, 0.15, 0);
  return mergeGeometries([disc.toNonIndexed(), stem.toNonIndexed()]);
})();
const KELP = mergeGeometries(
  [0, 1, 2].map((i) => {
    const g = new PlaneGeometry(0.34, 1, 1, 8);
    g.translate(0, 0.5, 0);
    g.rotateY((i / 3) * Math.PI);
    g.translate(Math.cos(i * 2.1) * 0.14, 0, Math.sin(i * 2.1) * 0.14);
    return g;
  })
);
const FISH = (() => {
  const body = new ConeGeometry(0.14, 0.55, 6);
  body.rotateX(Math.PI / 2);
  const tail = new ConeGeometry(0.12, 0.22, 3);
  tail.rotateX(-Math.PI / 2);
  tail.scale(0.3, 1, 1);
  tail.translate(0, 0, -0.34);
  return mergeGeometries([body, tail]);
})();
const AMMONITE = (() => {
  const shell = new TorusGeometry(0.32, 0.2, 8, 16);
  shell.rotateY(Math.PI / 2);
  const core = new SphereGeometry(0.2, 8, 6);
  core.scale(0.9, 1, 1);
  const arms = new ConeGeometry(0.16, 0.45, 6);
  arms.rotateX(Math.PI / 2);
  arms.translate(0, -0.18, 0.4);
  return mergeGeometries([shell, core, arms]);
})();
const GLOW = new SphereGeometry(1, 8, 6);

const SEAWEED = createSeaweedGeometry();

const MATERIALS = {
  rock: withGroundAO(new MeshStandardMaterial({ color: "#5b5a52", roughness: 0.95, flatShading: true, emissive: "#151a1e" }), {
    base: -0.8,
    height: 1.3,
    min: 0.5,
  }),
  coral: new MeshStandardMaterial({ color: "#ffffff", roughness: 0.7, emissive: "#ffffff", emissiveIntensity: 0.25, side: DoubleSide }),
  kelp: withSideSway(
    new MeshStandardMaterial({
      color: "#5f8a2e",
      emissive: "#2f5a1a",
      emissiveIntensity: 0.5,
      roughness: 0.8,
      side: DoubleSide,
      forceSinglePass: true,
    }),
    { uTime: sway.uTime, amount: 0.3, speed: 1.0 }
  ),
  seaweed: withSideSway(
    new MeshStandardMaterial({
      color: "#8fbf4a",
      emissive: "#2f4a14",
      emissiveIntensity: 0.3,
      roughness: 0.8,
      vertexColors: true,
      side: DoubleSide,
      forceSinglePass: true,
    }),
    { uTime: sway.uTime, amount: 0.32, speed: 1.2 }
  ),
  fish: new MeshBasicMaterial({ color: "#ffffff", toneMapped: false }),
  ammonite: new MeshStandardMaterial({ color: "#ffffff", roughness: 0.5, flatShading: true }),
  glow: new MeshBasicMaterial({ color: "#ffffff", toneMapped: false, transparent: true, blending: AdditiveBlending, depthWrite: false }),
};

// Ruta alrededor de la isla a distancia `d` de la hierba
const routePoint = (route, travel) => {
  const a = route.a0 + travel / DINO_MAX_RADIUS;
  return dinoSeaPoint(a, route.d + Math.sin(a * 3 + route.a0) * 3);
};
const heading = (route, travel, out) => {
  const p = routePoint(route, travel);
  const q = routePoint(route, travel + 0.3 * Math.sign(route.speed || 1));
  out.x = p[0];
  out.z = p[1];
  out.yaw = Math.atan2(q[0] - p[0], q[1] - p[1]);
  return out;
};

const useStatic = (ref, items, place, colorOf) =>
  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    items.forEach((item, i) => {
      place(item, dummy);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      if (colorOf) mesh.setColorAt(i, tint.set(colorOf(item)));
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [ref, items, place, colorOf]);

const placeRock = (r, o) => {
  o.position.set(r.x, r.y - r.size * 0.3, r.z);
  o.rotation.set(r.tilt, r.yaw, r.tilt * 0.5);
  o.scale.set(r.size * 1.2, r.size * 0.7, r.size);
};
const placeCoral = (c, o) => {
  o.position.set(c.x, c.y - 0.05, c.z);
  o.rotation.set(0, c.yaw, 0);
  o.scale.setScalar(c.size);
};
// Giros de 0 o π: el balanceo sigue el eje horizontal de la pantalla
const placeKelp = (k, o) => {
  o.position.set(k.x, k.y, k.z);
  o.rotation.set(0, k.yaw > Math.PI ? Math.PI : 0, 0);
  o.scale.set(1, k.height, 1);
};
const placeSeaweed = (s, o) => {
  o.position.set(s.x, s.y - 0.05, s.z);
  o.rotation.set(0, s.flip ? Math.PI : 0, 0);
  o.scale.set(s.width, s.height, s.width);
};
const coralColor = (c) => c.color;

const SeaBed = ({ lowQuality }) => {
  const rockMesh = useRef(null);
  const spongeMesh = useRef(null);
  const fanMesh = useRef(null);
  const kelpMesh = useRef(null);
  const seaweedMesh = useRef(null);
  const items = useMemo(() => {
    const keep = (list) => (lowQuality ? list.filter((_, i) => i % 2 === 0) : list);
    return {
      rocks: keep(rocks),
      sponges: keep(corals.filter((c) => c.kind === "sponge")),
      fans: keep(corals.filter((c) => c.kind === "fan")),
      kelp: keep(kelp),
      seaweed: keep(seaweed),
    };
  }, [lowQuality]);
  useStatic(rockMesh, items.rocks, placeRock);
  useStatic(spongeMesh, items.sponges, placeCoral, coralColor);
  useStatic(fanMesh, items.fans, placeCoral, coralColor);
  useStatic(kelpMesh, items.kelp, placeKelp);
  useStatic(seaweedMesh, items.seaweed, placeSeaweed);

  return (
    <>
      <instancedMesh key={`r${items.rocks.length}`} ref={rockMesh} args={[ROCK, MATERIALS.rock, items.rocks.length]} />
      <instancedMesh key={`s${items.sponges.length}`} ref={spongeMesh} args={[SPONGE, MATERIALS.coral, items.sponges.length]} />
      <instancedMesh key={`f${items.fans.length}`} ref={fanMesh} args={[FAN, MATERIALS.coral, items.fans.length]} />
      <instancedMesh
        key={`k${items.kelp.length}`}
        ref={kelpMesh}
        args={[KELP, MATERIALS.kelp, items.kelp.length]}
        frustumCulled={false}
      />
      <instancedMesh
        key={`w${items.seaweed.length}`}
        ref={seaweedMesh}
        args={[SEAWEED, MATERIALS.seaweed, items.seaweed.length]}
        frustumCulled={false}
      />
    </>
  );
};

// Bancos de peces
const Fish = () => {
  const mesh = useRef(null);
  const count = schools.reduce((n, s) => n + s.fish.length, 0);
  const pose = useMemo(() => ({ x: 0, z: 0, yaw: 0 }), []);
  useLayoutEffect(() => {
    let i = 0;
    schools.forEach((s) => s.fish.forEach(() => mesh.current.setColorAt(i++, tint.set(s.color).multiplyScalar(1.3))));
    mesh.current.instanceColor.needsUpdate = true;
  }, []);

  useFrame((state) => {
    if (!isDinoArea()) return;
    const t = state.clock.elapsedTime;
    let i = 0;
    schools.forEach((s) => {
      const p = heading(s, s.speed * t, pose);
      const sin = Math.sin(p.yaw);
      const cos = Math.cos(p.yaw);
      s.fish.forEach((f) => {
        const ox = f.ox + Math.sin(t * 0.9 + f.phase) * 0.3;
        const oz = f.oz + Math.cos(t * 0.7 + f.phase) * 0.4;
        dummy.position.set(p.x + cos * ox + sin * oz, s.y + f.oy + Math.sin(t * 1.7 + f.phase) * 0.12, p.z - sin * ox + cos * oz);
        dummy.rotation.set(0, p.yaw + Math.sin(t * 9 + f.phase) * 0.18, 0);
        dummy.scale.setScalar(f.scale);
        dummy.updateMatrix();
        mesh.current.setMatrixAt(i++, dummy.matrix);
      });
    });
    mesh.current.instanceMatrix.needsUpdate = true;
  });

  return <instancedMesh ref={mesh} args={[FISH, MATERIALS.fish, count]} frustumCulled={false} />;
};

// Amonites: conchas en espiral que nadan despacio dando tirones
const Ammonites = () => {
  const mesh = useRef(null);
  const pose = useMemo(() => ({ x: 0, z: 0, yaw: 0 }), []);
  useLayoutEffect(() => {
    ammonites.forEach((a, i) => mesh.current.setColorAt(i, tint.set(a.color)));
    mesh.current.instanceColor.needsUpdate = true;
  }, []);

  useFrame((state) => {
    if (!isDinoArea()) return;
    const t = state.clock.elapsedTime;
    ammonites.forEach((a, i) => {
      // Avanza a impulsos (como un calamar)
      const travel = a.speed * (t + Math.sin(t * 2 + a.phase) * 0.35);
      const p = heading(a, travel, pose);
      dummy.position.set(p.x, a.y + Math.sin(t * 0.8 + a.phase) * 0.3, p.z);
      dummy.rotation.set(Math.sin(t * 2 + a.phase) * 0.1, p.yaw, 0);
      dummy.scale.setScalar(a.size);
      dummy.updateMatrix();
      mesh.current.setMatrixAt(i, dummy.matrix);
    });
    mesh.current.instanceMatrix.needsUpdate = true;
  });

  return <instancedMesh ref={mesh} args={[AMMONITE, MATERIALS.ammonite, ammonites.length]} frustumCulled={false} />;
};

// Luces de la fosa del kraken (bioluminiscencia que late)
const Glows = () => {
  const mesh = useRef(null);
  useLayoutEffect(() => {
    glows.forEach((g, i) => mesh.current.setColorAt(i, tint.set(i % 3 ? "#5cf2ff" : "#9dff6b").multiplyScalar(2)));
    mesh.current.instanceColor.needsUpdate = true;
  }, []);
  useFrame((state) => {
    if (!isDinoArea()) return;
    const t = state.clock.elapsedTime;
    glows.forEach((g, i) => {
      dummy.position.set(g.x, g.y + Math.sin(t * 0.7 + g.phase) * 0.3, g.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.setScalar(g.size * (0.7 + 0.3 * Math.sin(t * 2.2 + g.phase)));
      dummy.updateMatrix();
      mesh.current.setMatrixAt(i, dummy.matrix);
    });
    mesh.current.instanceMatrix.needsUpdate = true;
  });
  return <instancedMesh ref={mesh} args={[GLOW, MATERIALS.glow, glows.length]} frustumCulled={false} />;
};

// Plesiosaurio: nada alrededor de la isla y cada cierto tiempo saca el cuello del agua
const NECK_UP_TIME = 4;
const SWIM_Y = -2.6;
const Plesiosaur = ({ data }) => {
  const root = useRef(null);
  const neckRef = useRef(null);
  const flipFLRef = useRef(null);
  const flipFRRef = useRef(null);
  const flipBLRef = useRef(null);
  const flipBRRef = useRef(null);
  const pose = useMemo(() => ({ x: 0, z: 0, yaw: 0 }), []);

  useFrame((state) => {
    const g = root.current;
    if (!g || !isDinoArea()) return;
    const t = state.clock.elapsedTime;
    const p = heading(data, data.speed * t, pose);
    const u = (t + data.offset) % data.period;
    const lift = u < NECK_UP_TIME ? Math.sin(Math.PI * (u / NECK_UP_TIME)) : 0;
    const up = Math.min(1, lift * 1.6);
    g.position.set(p.x, SWIM_Y + up * 1.3 + Math.sin(t * 0.9 + data.offset) * 0.15, p.z);
    g.rotation.set(-up * 0.12, p.yaw, Math.sin(t * 0.5 + data.offset) * 0.08, "YXZ");
    if (neckRef.current) {
      neckRef.current.rotation.x = -up * 1.15 + Math.sin(t * 1.3 + data.offset) * 0.08;
      neckRef.current.rotation.y = Math.sin(t * 0.7 + data.offset) * (0.15 + up * 0.25);
    }
    // Aletas: las de delante y detrás baten desfasadas
    const f = Math.sin(t * 2.4 + data.offset) * 0.5;
    const b = Math.sin(t * 2.4 + data.offset + 1.4) * 0.4;
    if (flipFLRef.current) flipFLRef.current.rotation.z = f;
    if (flipFRRef.current) flipFRRef.current.rotation.z = -f;
    if (flipBLRef.current) flipBLRef.current.rotation.z = b;
    if (flipBRRef.current) flipBRRef.current.rotation.z = -b;
  });

  return (
    <group ref={root}>
      <PlesioModel neckRef={neckRef} flipFLRef={flipFLRef} flipFRRef={flipFRRef} flipBLRef={flipBLRef} flipBRRef={flipBRRef} />
    </group>
  );
};

const DinoSea = () => {
  const lowQuality = useGameStore((s) => s.lowQuality);
  useFrame((state) => {
    sway.uTime.value = state.clock.elapsedTime;
  });
  return (
    <>
      <SeaBed lowQuality={lowQuality} />
      <Fish />
      <Ammonites />
      <Glows />
      {plesios.map((d, i) => (
        <Plesiosaur key={i} data={d} />
      ))}
    </>
  );
};

export default DinoSea;
