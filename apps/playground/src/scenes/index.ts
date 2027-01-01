import { contrails, missileSmoke, seaSpray, wingVapor } from "./air";
import { solvedVapor } from "./solvedVapor";
import { controls } from "./controls";
import { damage, explosions } from "./fires";
import { aircraftExplosion, damageOnSkin } from "./hitFighter";
import { bulletImpacts, countermeasures, gunfire, lights } from "./lamps";
import { landing, wetLanding } from "./runway";
import { hud } from "./cockpit";
import { halfResolution, jets, plumeLight, rockets } from "./plumes";
import { propellers, rotorDust, rotorSpray } from "./rotor";
import { together } from "./together";
import type { BuildScene } from "./types";

/** The scenes of the picture checks, by the name in `?scene=`. */
export const SCENES: ReadonlyMap<string, BuildScene> = new Map([
  ["jets", jets],
  ["rockets", rockets],
  ["half-resolution", halfResolution],
  ["plume-light", plumeLight],
  ["wing-vapor", wingVapor],
  ["solved-vapor", solvedVapor],
  ["sea-spray", seaSpray],
  ["contrails", contrails],
  ["missile-smoke", missileSmoke],
  ["lights", lights],
  ["countermeasures", countermeasures],
  ["gunfire", gunfire],
  ["bullet-impacts", bulletImpacts],
  ["controls", controls],
  ["explosions", explosions],
  ["damage", damage],
  ["damage-on-skin", damageOnSkin],
  ["aircraft-explosion", aircraftExplosion],
  ["together", together],
  ["rotor-dust", rotorDust],
  ["rotor-spray", rotorSpray],
  ["propellers", propellers],
  ["landing", landing],
  ["wet-landing", wetLanding],
  ["hud", hud],
]);
