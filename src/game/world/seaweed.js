import { BufferGeometry, Float32BufferAttribute } from "three";

// Algas que se mecen de lado a lado (las usan el mar de la isla principal y el
// de los dinosaurios). Todo el movimiento va en el shader: por frame solo cuesta
// actualizar el uniform uTime que ya comparte cada escena.

// Mata low-poly: varias frondas (cintas que se estrechan hacia la punta) con
// hojitas alternas. Altura 1 con la base en y = 0; el color por vértice va de
// oscuro en la base a claro en la punta (el tono lo pone el material).
const FRONDS = 5;
const STEPS = 7;
const WIDTH = 0.24;

export const createSeaweedGeometry = () => {
  const pos = [];
  const col = [];
  const shade = (y) => {
    const v = 0.6 + 0.5 * y;
    return [v * (1 + y * 0.08), v, v * (1 - y * 0.12)];
  };
  const tri = (a, b, c) => {
    pos.push(...a, ...b, ...c);
    col.push(...shade(a[1]), ...shade(b[1]), ...shade(c[1]));
  };
  for (let f = 0; f < FRONDS; f++) {
    const ang = (f / FRONDS) * Math.PI * 2 + 0.4;
    const top = 0.62 + ((f * 7) % 5) * 0.095; // alturas distintas dentro de la mata
    const bx = Math.cos(ang) * 0.2;
    const bz = Math.sin(ang) * 0.2;
    // La fronda mira hacia fuera de la mata y se curva un poco hacia ese lado
    const sx = -Math.sin(ang);
    const sz = Math.cos(ang);
    const at = (k, side) => {
      const t = k / STEPS;
      const y = t * top;
      const lean = t * t * 0.3;
      const w = WIDTH * (0.6 + Math.sin(t * Math.PI) * 0.6) * (1 - t * 0.7) * side;
      return [bx + Math.cos(ang) * lean + sx * w, y, bz + Math.sin(ang) * lean + sz * w];
    };
    for (let k = 0; k < STEPS; k++) {
      const a0 = at(k, -1);
      const a1 = at(k, 1);
      const b0 = at(k + 1, -1);
      const b1 = at(k + 1, 1);
      tri(a0, a1, b1);
      tri(a0, b1, b0);
      // Hojita alterna en el borde
      if (k > 0 && k < STEPS - 1) {
        const side = k % 2 ? 1 : -1;
        const root = at(k, side);
        const up = at(k + 1, side);
        const tip = [root[0] + sx * side * 0.26, root[1] + 0.08, root[2] + sz * side * 0.26];
        tri(root, tip, up);
      }
    }
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new Float32BufferAttribute(pos, 3));
  g.setAttribute("color", new Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g;
};

// Balanceo de lado a lado en una sola dirección: el eje horizontal de la
// pantalla en la vista isométrica (las instancias se giran 0 o π para que el
// eje no cambie). Más fuerte cuanto más alto (`position.y` 0..1 en la geometría).
export const withSideSway = (material, { uTime, amount = 0.3, speed = 1.2 }) => {
  const prev = material.onBeforeCompile;
  const prevKey = material.customProgramCacheKey;
  material.onBeforeCompile = (shader, renderer) => {
    prev.call(material, shader, renderer);
    shader.uniforms.uTime = uTime;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nuniform float uTime;")
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
        #ifdef USE_INSTANCING
          float swayPhase = instanceMatrix[3].x * 0.37 + instanceMatrix[3].z * 0.29;
        #else
          float swayPhase = 0.0;
        #endif
        float swayBend = position.y * position.y;
        float swayWave = sin(uTime * ${speed.toFixed(3)} + swayPhase + position.y * 1.2)
          + 0.25 * sin(uTime * ${(speed * 2.3).toFixed(3)} + swayPhase * 1.7);
        transformed.xz += vec2(0.7071, -0.7071) * swayWave * ${amount.toFixed(3)} * swayBend;`
      );
  };
  material.customProgramCacheKey = () => `${prevKey.call(material)}|sideSway:${amount}:${speed}`;
  material.needsUpdate = true;
  return material;
};
