import { pierHeight } from "../config/cityLayout";
import { floorHeight, SUB_DEPTH } from "../config/islandShape";
import { inPlain } from "../config/quest";

// Altura a la que flota el coche: planicie, muelle, suelo o fondo del agua
export const rideHeight = (x, z) => {
  if (inPlain(x, z)) return 0;
  const pier = pierHeight(x, z);
  if (pier !== null) return pier;
  return Math.max(floorHeight(x, z), SUB_DEPTH);
};
