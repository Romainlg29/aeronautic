import { contrails, missileSmoke, wingVapor } from "./air";
import { controls } from "./controls";
import { damage, explosions } from "./fires";
import { countermeasures, gunfire, lights } from "./lamps";
import { landing, wetLanding } from "./runway";
import { hud } from "./cockpit";
import { halfResolution, jets, rockets } from "./plumes";
import { propellers, rotorDust, rotorSpray } from "./rotor";
import { together } from "./together";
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
  ["explosions", explosions],
  ["damage", damage],
  ["together", together],
  ["rotor-dust", rotorDust],
  ["rotor-spray", rotorSpray],
  ["propellers", propellers],
  ["landing", landing],
  ["wet-landing", wetLanding],
  ["hud", hud],
]);
