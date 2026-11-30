import { useLayoutEffect, useMemo, useRef } from "react";
import {
  CanvasTexture,
  Color,
  ConeGeometry,
  DoubleSide,
  CylinderGeometry,
  MeshStandardMaterial,
  Object3D,
  PlaneGeometry,
  SRGBColorSpace,
} from "three";
import { city } from "../config/cityLayout";
import { groundHeight, SHORE_DEPTH, BEACH_WIDTH } from "../config/islandShape";

const groundY = (x, z) => groundHeight(x, z) ?? 0;
// La arena baja hacia el mar: las toallas se inclinan con ella
const SLOPE = Math.atan(SHORE_DEPTH / BEACH_WIDTH);

// Rayas blancas y grises: el color de cada toalla lo pone la instancia
const createStripes = () => {
  const canvas = document.createElement("canvas");
  canvas.width = 64;
  canvas.height = 128;
  const g = canvas.getContext("2d");
  for (let i = 0; i < 8; i++) {
    g.fillStyle = i % 2 === 0 ? "#ffffff" : "#6a6a7a";
    g.fillRect(0, i * 16, 64, 16);
  }
  g.fillStyle = "#ffffff";
  g.fillRect(0, 0, 4, 128);
  g.fillRect(60, 0, 4, 128);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
};

const TOWEL_GEOMETRY = new PlaneGeometry(1.15, 2.1).rotateX(-Math.PI / 2);
const POLE_GEOMETRY = new CylinderGeometry(0.04, 0.04, 2.3, 6).translate(0, 1.15, 0);
const CANOPY_GEOMETRY = new ConeGeometry(1.35, 0.55, 8, 1, true).translate(0, 2.25, 0);
const POLE_MATERIAL = new MeshStandardMaterial({ color: "#d8d0e8", metalness: 0.6, roughness: 0.3 });

const useInstances = (ref, items, place, colored) => {
  useLayoutEffect(() => {
    const dummy = new Object3D();
    const color = new Color();
    items.forEach((item, i) => {
      place(dummy, item);
      dummy.updateMatrix();
      ref.current.setMatrixAt(i, dummy.matrix);
      if (colored) ref.current.setColorAt(i, color.set(item.color));
    });
    ref.current.instanceMatrix.needsUpdate = true;
    if (ref.current.instanceColor) ref.current.instanceColor.needsUpdate = true;
    ref.current.computeBoundingSphere();
  }, [ref, items, place, colored]);
};

const placeTowel = (dummy, t) => {
  dummy.position.set(t.x, groundY(t.x, t.z) + 0.03, t.z);
  // +z local apunta a tierra (donde la arena está más alta)
  dummy.rotation.set(-SLOPE, t.yaw, 0, "YXZ");
  dummy.scale.setScalar(1);
};

const placeUmbrella = (dummy, u) => {
  dummy.position.set(u.x, groundY(u.x, u.z), u.z);
  dummy.rotation.set(u.tilt, 0, u.tilt * 0.5);
  dummy.scale.setScalar(1);
};

const BeachSet = () => {
  const towels = useRef(null);
  const poles = useRef(null);
  const canopies = useRef(null);
  const materials = useMemo(() => {
    return {
      towel: new MeshStandardMaterial({ map: createStripes(), roughness: 0.9, emissive: "#1a0a26" }),
      canopy: new MeshStandardMaterial({ color: "#ffffff", roughness: 0.7, side: DoubleSide, emissive: "#20102a" }),
    };
  }, []);

  useInstances(towels, city.towels, placeTowel, true);
  useInstances(poles, city.umbrellas, placeUmbrella);
  useInstances(canopies, city.umbrellas, placeUmbrella, true);

  return (
    <>
      <instancedMesh ref={towels} args={[TOWEL_GEOMETRY, materials.towel, city.towels.length]} />
      <instancedMesh ref={poles} args={[POLE_GEOMETRY, POLE_MATERIAL, city.umbrellas.length]} />
      <instancedMesh ref={canopies} args={[CANOPY_GEOMETRY, materials.canopy, city.umbrellas.length]} />
    </>
  );
};

export default BeachSet;
