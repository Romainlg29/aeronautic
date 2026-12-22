import { resolveAfterburnerParams } from "@aeronautic/afterburner";
import { findSurfaces } from "@aeronautic/controls";
import type { Mesh, Object3D } from "three";
import { buildAircraft, measureShape } from "../../src/aircraft";
import { type AircraftOptions } from "../../src/aircraftOptions";
import { loadFighter } from "./fighter";

// The docs' fighter, ready to fly: measured once, for every test

// Not the shape the air flies round: the gear, its doors and bays, and the
// pylons, all hanging below the aircraft in its rest pose
const NOT_THE_SHAPE =
  /^(GEAR_|DOOR_|HINGE_Gear|CTRL_Gear|HINGE_Door|CTRL_Door|PYLON_|LIB_Pylon|BAY_|GEAR)/;

const { scene } = await loadFighter();

scene.traverse((node) => {
  if (node.userData.visible_default === false) node.visible = false;
});

export const fighterShape = measureShape(scene, {
  filter: (mesh: Mesh) => {
    for (let node: Object3D | null = mesh; node; node = node.parent) {
      if (!node.visible || NOT_THE_SHAPE.test(node.name)) return false;
    }

    return true;
  },
  surfaces: findSurfaces(scene),
});

const settings = resolveAfterburnerParams({ nozzleRadiusMeters: 0.29 });
const RADIANS_PER_DEGREE = Math.PI / 180;

/**
 * The fighter: 20 t, two engines that vector 4° up and down, 9.5° across.
 * @param options What to change
 * @returns The aircraft
 */
export const fighter = (options: Partial<AircraftOptions> = {}) =>
  buildAircraft(
    fighterShape,
    {
      massKilograms: 20_000,
      engines: ["FX_Exhaust_L", "FX_Exhaust_R"].map((name) => ({
        settings,
        at: scene.getObjectByName(name)!,
        vectoring: {
          pitchRadians: 4 * RADIANS_PER_DEGREE,
          yawRadians: 9.5 * RADIANS_PER_DEGREE,
        },
      })),
      ...options,
    },
    scene,
  );
