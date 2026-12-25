import { contrails, wingVapor } from "./air";
import { controls } from "./controls";
import { countermeasures, lights } from "./lamps";
import { halfResolution, jets, rockets } from "./plumes";
import { rotorDust, rotorSpray } from "./rotor";
import type { BuildScene } from "./types";

/** The scenes of the picture checks, by the name in `?scene=`. */
export const SCENES: ReadonlyMap<string, BuildScene> = new Map([
  ["jets", jets],
  ["rockets", rockets],
  ["half-resolution", halfResolution],
  ["wing-vapor", wingVapor],
  ["contrails", contrails],
  ["lights", lights],
  ["countermeasures", countermeasures],
  ["controls", controls],
  ["rotor-dust", rotorDust],
  ["rotor-spray", rotorSpray],
]);
