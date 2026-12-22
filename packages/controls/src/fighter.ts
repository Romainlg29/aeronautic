import {
  addEngine,
  type Engine,
  type EngineOptions,
  engineSides,
} from "./Engine";
import {
  ailerons,
  airbrakes,
  canards,
  cockpit,
  combineDrives,
  dragRudders,
  elevators,
  elevons,
  flaps,
  gear,
  leadingEdgeFlaps,
  rudders,
  spoilers,
  stabilators,
} from "./parts";
import type { ControlDrive } from "./driveOptions";
import type { ControlRig } from "./ControlRig";

// Every part of a fighter, driven the way a fighter's are: each of the parts,
// and an engine for each side with a nozzle

/**
 * How a fighter's parts are driven.
 */
export type FighterControlsOptions = {
  /** How much of an elevon's or a stabilator's throw is pitch. 0.6 by default */
  pitchShare?: number;

  /** How each engine is driven, as its throttle or its vectoring */
  engine?: Omit<EngineOptions, "side" | "anchor">;
};

/**
 * A fighter's parts, all driven.
 */
export type FighterControls = ControlDrive & {
  /** An engine for each side with a nozzle */
  readonly engines: readonly Engine[];
};

/**
 * Drive every part of a fighter from the flight.
 * @param rig The rig
 * @param options How
 * @returns The drives, and the engines
 * @example
 * ```tsx
 * import { Flight } from "@aeronautic/core";
 * import { ControlRig, fighterControls } from "@aeronautic/controls";
 * import type { Object3D } from "three";
 *
 * declare const model: Object3D;
 *
 * const rig = new ControlRig(model, { source: new Flight({ throttle: 1 }) });
 *
 * fighterControls(rig);
 * rig.update(1 / 60);
 * ```
 */
export const fighterControls = (
  rig: ControlRig,
  options: FighterControlsOptions = {},
): FighterControls => {
  const tail = {
    get pitchShare() {
      return options.pitchShare;
    },
  };

  const engines = engineSides(rig).map((side) =>
    addEngine(rig, { ...options.engine, side }),
  );

  const drives = combineDrives([
    ailerons(rig),
    elevators(rig),
    elevons(rig, tail),
    stabilators(rig, tail),
    canards(rig),
    rudders(rig),
    flaps(rig),
    leadingEdgeFlaps(rig),
    airbrakes(rig),
    spoilers(rig),
    dragRudders(rig),
    gear(rig),
    cockpit(rig),
    {
      parts: engines.flatMap((engine) => [
        ...engine.parts.pitch,
        ...engine.parts.yaw,
        ...engine.parts.petals,
      ]),
      refresh: () => {
        for (const engine of engines) engine.refresh();
      },
      dispose: () => {
        for (const engine of engines) engine.dispose();
      },
    },
  ]);

  return {
    engines,
    get parts() {
      return drives.parts;
    },
    refresh: drives.refresh,
    dispose: drives.dispose,
  };
};
