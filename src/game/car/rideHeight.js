import { pierHeight } from "../config/cityLayout";
import { dinoFloor, inDinoWorld } from "../config/dinoIsland";
import { floorHeight, SUB_DEPTH } from "../config/islandShape";

// Altura a la que flota el coche: isla de los dinosaurios, muelle, suelo o fondo del agua
export const rideHeight = (x, z) => {
  if (inDinoWorld(x, z)) return Math.max(dinoFloor(x, z), SUB_DEPTH);
  const pier = pierHeight(x, z);
  if (pier !== null) return pier;
  return Math.max(floorHeight(x, z), SUB_DEPTH);
};
