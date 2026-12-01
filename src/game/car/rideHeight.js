import { pierHeight } from "../config/cityLayout";
import { dinoDiveLimit, dinoFloor, inDinoWorld } from "../config/dinoIsland";
import { floorHeight, SUB_DEPTH } from "../config/islandShape";

// Altura a la que flota el coche: isla de los dinosaurios, muelle, suelo o fondo
// del agua. En los cañones y el talud de los dinosaurios baja más hondo.
export const rideHeight = (x, z) => {
  if (inDinoWorld(x, z)) {
    const floor = dinoFloor(x, z);
    return Math.max(floor, dinoDiveLimit(floor, SUB_DEPTH));
  }
  const pier = pierHeight(x, z);
  if (pier !== null) return pier;
  return Math.max(floorHeight(x, z), SUB_DEPTH);
};
