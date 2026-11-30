import { Color, MeshStandardMaterial } from "three";

export const waterUniforms = { uTime: { value: 0 } };

// Agua: plano oscuro con oleaje suave (desplazamiento de vértices en el shader)
const createWaterMaterial = () => {
  const material = new MeshStandardMaterial({
    color: "#0b4a72",
    emissive: new Color("#0f6f9f"),
    emissiveIntensity: 0.32,
    roughness: 0.18,
    metalness: 0.55,
    transparent: true,
    opacity: 0.58,
  });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = waterUniforms.uTime;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nuniform float uTime;")
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
        vec4 wp = modelMatrix * vec4(position, 1.0);
        transformed.z += sin(wp.x * 0.18 + uTime * 1.1) * 0.08 + cos(wp.z * 0.23 + uTime * 0.8) * 0.07;`
      );
  };
  return material;
};

// Un único material compartido (también lo usa el mar de la isla de los dinosaurios)
let waterMaterial = null;
export const getWaterMaterial = () => {
  if (!waterMaterial) waterMaterial = createWaterMaterial();
  return waterMaterial;
};
