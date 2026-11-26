import { interactionGroups } from "@react-three/rapier";

const GROUND = 0;
const CAR = 1;
const BUILDING = 2;
const DEBRIS = 3;
const ALIEN = 4;
const SENSOR = 5;
const WALL = 6;
const PROP = 7; // bancos, canecas, paradas de bus, farolas
const PIECE = 8; // basura y vidrios que salen volando

// Dos colliders interactúan solo si cada uno está en el filtro del otro.
// Aliens y objetos urbanos no chocan físicamente con el coche: lo detectan con
// un sensor, así no lo frenan en seco ni actúan como muros mientras están quietos.
export const groups = {
  ground: interactionGroups(GROUND, [CAR, BUILDING, DEBRIS, ALIEN, PROP, PIECE]),
  wall: interactionGroups(WALL, [CAR, DEBRIS, ALIEN, PROP, PIECE]),
  car: interactionGroups(CAR, [GROUND, BUILDING, DEBRIS, WALL, SENSOR]),
  building: interactionGroups(BUILDING, [CAR, DEBRIS, ALIEN, PROP, PIECE]),
  debris: interactionGroups(DEBRIS, [GROUND, CAR, BUILDING, DEBRIS, ALIEN, WALL, PROP]),
  alien: interactionGroups(ALIEN, [GROUND, BUILDING, DEBRIS, WALL]),
  prop: interactionGroups(PROP, [GROUND, BUILDING, DEBRIS, WALL, PROP]),
  piece: interactionGroups(PIECE, [GROUND, BUILDING, WALL]),
  sensor: interactionGroups(SENSOR, [CAR]),
};
