import { contrails, missileSmoke, wingVapor } from "./air";
import { controls } from "./controls";
import { hud } from "./cockpit";
import { countermeasures, lights } from "./lamps";
import { halfResolution, jets, rockets } from "./plumes";
import type { BuildScene } from "./types";

/** The scenes of the picture checks, by the name in `?scene=`. */
export const SCENES: ReadonlyMap<string, BuildScene> = new Map([
  ["jets", jets],
  ["rockets", rockets],
  ["half-resolution", halfResolution],
  ["wing-vapor", wingVapor],
  ["contrails", contrails],
  ["missile-smoke", missileSmoke],
  ["lights", lights],
  ["countermeasures", countermeasures],
  ["controls", controls],
  ["hud", hud],
]);
