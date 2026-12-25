import { contrails, missileSmoke, wingVapor } from "./air";
import { controls } from "./controls";
import { countermeasures, gunfire, lights } from "./lamps";
import { landing, wetLanding } from "./runway";
import { hud } from "./cockpit";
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
  ["gunfire", gunfire],
  ["controls", controls],
  ["landing", landing],
  ["wet-landing", wetLanding],
  ["hud", hud],
]);
