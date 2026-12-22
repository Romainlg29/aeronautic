import { resolve_afterburner_params } from "@aeronautic/afterburner";
import { find_surfaces } from "@aeronautic/controls";
import type { Mesh, Object3D } from "three";
import {
  build_aircraft,
  measure_shape,
  type AircraftOptions,
} from "./aircraft";
import { load_fighter } from "./fighter.fixture";

// The docs' fighter, ready to fly: measured once, for every test

// Not the shape the air flies round: the gear, its doors and bays, and the
// pylons, all hanging below the aircraft in its rest pose
const NOT_THE_SHAPE =
  /^(GEAR_|DOOR_|HINGE_Gear|CTRL_Gear|HINGE_Door|CTRL_Door|PYLON_|LIB_Pylon|BAY_|GEAR)/;

const { scene } = await load_fighter();

scene.traverse((node) => {
  if (node.userData.visible_default === false) node.visible = false;
});

export const fighter_shape = measure_shape(scene, {
  filter: (mesh: Mesh) => {
    for (let node: Object3D | null = mesh; node; node = node.parent)
      if (!node.visible || NOT_THE_SHAPE.test(node.name)) return false;

    return true;
  },
  surfaces: find_surfaces(scene),
});

const settings = resolve_afterburner_params({ nozzleRadiusM: 0.29 });
const DEG = Math.PI / 180;

/**
 * The fighter: 20 t, two engines that vector 4° up and down, 9.5° across.
 * @param options What to change
 * @returns The aircraft
 */
export const fighter = (options: Partial<AircraftOptions> = {}) =>
  build_aircraft(
    fighter_shape,
    {
      massKg: 20_000,
      engines: ["FX_Exhaust_L", "FX_Exhaust_R"].map((name) => ({
        settings,
        at: scene.getObjectByName(name)!,
        vectoring: { pitchRad: 4 * DEG, yawRad: 9.5 * DEG },
      })),
      ...options,
    },
    scene,
  );
