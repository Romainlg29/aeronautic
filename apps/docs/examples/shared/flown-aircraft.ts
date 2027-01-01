import { resolveAfterburnerParams } from "@aeronautic/afterburner";
import { findSurfaces } from "@aeronautic/controls";
import { degreesToRadians } from "@aeronautic/core";
import {
  buildAircraft,
  type CollisionShape,
  measureShape,
  type WheelInput,
} from "@aeronautic/flight-model";
import { useMemo } from "react";
import type { Object3D, Vector3Tuple } from "three";
import { airframeOnly } from "./fighter";

/** The engine the plumes draw, sized as the exit modelled. */
const ENGINE = resolveAfterburnerParams({ nozzleRadiusMeters: 0.29 });
const ENGINES_AT: Vector3Tuple[] = [
  [-0.75, 0.05, 7],
  [0.75, 0.05, 7],
];

/** The gimbal's own limits, as the model gives them. */
const GIMBAL = {
  pitchRadians: degreesToRadians(4),
  yawRadians: degreesToRadians(9.5),
};

/** Its two engines, the nozzles moving. */
export const FIGHTER_ENGINES = ENGINES_AT.map((at) => ({
  settings: ENGINE,
  at,
  vectoring: GIMBAL,
}));

/** The fighter as what flies: its shape off the model, its thrust its plumes'. */
export const useAircraft = (
  scene: Object3D,
  isVectoring: boolean,
  wheels?: readonly WheelInput[],
  collision?: CollisionShape,
) => {
  // Before the surfaces are driven: measured as the model rests
  const shape = useMemo(
    () =>
      measureShape(scene, {
        filter: airframeOnly,
        surfaces: findSurfaces(scene),
      }),
    [scene],
  );

  const aircraft = useMemo(
    () =>
      buildAircraft(shape, {
        massKilograms: 20_000,
        engines: isVectoring
          ? FIGHTER_ENGINES
          : FIGHTER_ENGINES.map(({ settings, at }) => ({ settings, at })),
        wheels,
        collision,
      }),
    [shape, isVectoring, wheels, collision],
  );

  return { shape, aircraft };
};
