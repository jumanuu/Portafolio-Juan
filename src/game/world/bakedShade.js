import { CanvasTexture, LinearFilter, LinearMipmapLinearFilter, Vector4 } from "three";

// Sombreado horneado: casi todo se calcula una vez al cargar y por frame solo
// cuesta una lectura de textura (suelo) o unas instrucciones (objetos).
//
// - createShadeTexture: textura en escala de grises (1 = luz) con la oclusión
//   bajo cada objeto y su sombra proyectada según la dirección del sol.
// - withBakedShade: el suelo multiplica su color final por esa textura.
// - withGroundAO / groundAOVariant: oscurece la base de cada objeto según su
//   altura (oclusión de contacto), sin texturas.

// Dirección del sol (desde el suelo hacia la luz), igual que la luz de AreaLights
export const SUN_POSITION = [20, 40, 10];
const SHADOW_STRETCH = 0.55; // largo de la sombra por unidad de altura (más corta que la real: se lee mejor)

// --- Textura de sombra -------------------------------------------------------
// `rect`: { x0, z0, size } en el mundo. `casters`: lista de
//   { kind: "rect", x, z, w, d, h }  (edificios: huella y altura)
//   { kind: "circle", x, z, r, h, base }  (copas, rocas: radio, altura de la copa)
// `ao` y `cast`: opacidad de la oclusión y de la sombra proyectada (0..1).
export const createShadeTexture = ({ rect, casters, resolution = 2048, ao = 0.55, cast = 0.4 }) => {
  const t0 = performance.now();
  const px = resolution / rect.size; // píxeles por unidad
  const [sx, sy, sz] = SUN_POSITION;
  const ox = (-sx / sy) * SHADOW_STRETCH;
  const oz = (-sz / sy) * SHADOW_STRETCH;
  const toPx = (x, z) => [(x - rect.x0) * px, (z - rect.z0) * px];

  const layer = (draw) => {
    const c = document.createElement("canvas");
    c.width = resolution;
    c.height = resolution;
    const g = c.getContext("2d");
    g.fillStyle = "#000";
    draw(g);
    return c;
  };
  // Oclusión: la huella un poco más grande
  const aoLayer = layer((g) => {
    casters.forEach((o) => {
      const [cx, cz] = toPx(o.x, o.z);
      g.beginPath();
      if (o.kind === "rect") {
        g.rect(cx - (o.w / 2 + 0.4) * px, cz - (o.d / 2 + 0.4) * px, (o.w + 0.8) * px, (o.d + 0.8) * px);
      } else {
        g.arc(cx, cz, (o.foot ?? o.r * 0.6) * px, 0, Math.PI * 2);
      }
      g.fill();
    });
  });
  // Sombra proyectada: la huella barrida hacia donde no da el sol
  const castLayer = layer((g) => {
    casters.forEach((o) => {
      const steps = Math.max(2, Math.ceil(o.h / 1.5));
      for (let k = 0; k <= steps; k++) {
        const hk = (o.base ?? 0) + ((o.h - (o.base ?? 0)) * k) / steps;
        const [cx, cz] = toPx(o.x + ox * hk, o.z + oz * hk);
        g.beginPath();
        if (o.kind === "rect") g.rect(cx - (o.w / 2) * px, cz - (o.d / 2) * px, o.w * px, o.d * px);
        else g.arc(cx, cz, o.r * px * (o.base !== undefined && k === 0 ? 0.6 : 1), 0, Math.PI * 2);
        g.fill();
      }
    });
  });

  const canvas = document.createElement("canvas");
  canvas.width = resolution;
  canvas.height = resolution;
  const g = canvas.getContext("2d");
  g.fillStyle = "#fff";
  g.fillRect(0, 0, resolution, resolution);
  // Cada capa se dibuja fuera del canvas y solo su sombra difuminada cae dentro:
  // un único desenfoque por capa (shadowBlur funciona en todos los navegadores)
  const blurred = (src, alpha, blurUnits) => {
    g.save();
    g.shadowColor = `rgba(0, 0, 0, ${alpha})`;
    g.shadowBlur = blurUnits * px;
    g.shadowOffsetX = resolution * 2;
    g.drawImage(src, -resolution * 2, 0);
    g.restore();
  };
  blurred(castLayer, cast, 2.2);
  blurred(aoLayer, ao, 1.4);

  const texture = new CanvasTexture(canvas);
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.flipY = false;
  texture.userData.bakeMs = performance.now() - t0;
  return texture;
};

// --- Parche del suelo ----------------------------------------------------------
// Encadena con el onBeforeCompile que ya tenga el material (balanceo, agua...)
const chain = (material, key, patch) => {
  const prev = material.onBeforeCompile;
  const prevKey = material.customProgramCacheKey;
  material.onBeforeCompile = (shader, renderer) => {
    prev.call(material, shader, renderer);
    patch(shader);
  };
  material.customProgramCacheKey = () => `${prevKey.call(material)}|${key}`;
  material.needsUpdate = true;
  return material;
};

const WORLD_POS = `
  vec4 bakedWorld = vec4(transformed, 1.0);
  #ifdef USE_INSTANCING
    bakedWorld = instanceMatrix * bakedWorld;
  #endif
  bakedWorld = modelMatrix * bakedWorld;`;

// `shade`: { texture, rect: { x0, z0, size }, strength }
export const withBakedShade = (material, shade) =>
  chain(material, "bakedShade", (shader) => {
    shader.uniforms.uShadeMap = { value: shade.texture };
    shader.uniforms.uShadeRect = { value: new Vector4(shade.rect.x0, shade.rect.z0, 1 / shade.rect.size, shade.strength ?? 1) };
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec2 vShadeXZ;")
      .replace("#include <project_vertex>", `#include <project_vertex>\n${WORLD_POS}\nvShadeXZ = bakedWorld.xz;`);
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform sampler2D uShadeMap;\nuniform vec4 uShadeRect;\nvarying vec2 vShadeXZ;")
      .replace(
        "#include <opaque_fragment>",
        `#include <opaque_fragment>
        float bakedShade = texture2D(uShadeMap, (vShadeXZ - uShadeRect.xy) * uShadeRect.z).r;
        gl_FragColor.rgb *= mix(1.0, bakedShade, uShadeRect.w);`
      );
  });

// --- Oclusión en la base de los objetos -----------------------------------------
// La altura se mide desde el origen del objeto (o de cada instancia, en unidades
// del mundo): por debajo de `base` queda en `min`, desde `base + height` sin efecto.
export const withGroundAO = (material, { height = 2, min = 0.55, base = 0 } = {}) =>
  chain(material, `groundAO:${height}:${min}:${base}`, (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying float vAoY;")
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
        #ifdef USE_INSTANCING
          vAoY = (instanceMatrix * vec4(transformed, 1.0)).y - instanceMatrix[3].y;
        #else
          vAoY = transformed.y;
        #endif`
      );
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying float vAoY;")
      .replace(
        "#include <opaque_fragment>",
        `#include <opaque_fragment>
        gl_FragColor.rgb *= mix(${min.toFixed(3)}, 1.0, smoothstep(${base.toFixed(3)}, ${(base + height).toFixed(3)}, vAoY));`
      );
  });

// Copia del material con oclusión (para no tocar el original que comparten los escombros)
const variants = new WeakMap();
export const groundAOVariant = (material, options) => {
  if (!material?.isMeshStandardMaterial || material.transparent) return material;
  if (!variants.has(material)) variants.set(material, withGroundAO(material.clone(), options));
  return variants.get(material);
};
