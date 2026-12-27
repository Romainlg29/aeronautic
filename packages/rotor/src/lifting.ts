import { STANDARD_GRAVITY } from "@aeronautic/core";
import { frictionVelocity, type Outwash } from "./outwash";
import type { RotorSurface } from "./surfaces";

// How much of the ground the outwash lifts, and what it does to the light
// See docs/design/rotor.md

/** White's saltation constant */
const SALTATION = 2.61;

/** Air's dynamic viscosity on a standard day, Pa s */
const AIR_VISCOSITY = 1.81e-5;

/** Where the ground is looked at, out to this many radii */
const REACH_RADII = 8;

/** Rings of ground, from under the hub out. */
export const LIFT_RINGS = 48;

/**
 * How much a square metre of ground gives up a second: White's saltation
 * flux past the threshold, times what of it goes up.
 * @param frictionMetersPerSecond The friction velocity on it
 * @param surface What it is made of
 * @param densityKilogramsPerCubicMeter The air
 * @returns Kilograms per square metre a second
 * @example
 * ```tsx
 * import { liftedFlux } from "@aeronautic/rotor/physics";
 * import { ROTOR_SURFACE } from "@aeronautic/rotor";
 *
 * console.log(liftedFlux(0.8, ROTOR_SURFACE.dust, 1.225));
 * ```
 */
export const liftedFlux = (
  frictionMetersPerSecond: number,
  surface: RotorSurface,
  densityKilogramsPerCubicMeter: number,
): number => {
  const threshold = surface.thresholdMetersPerSecond;

  if (!(frictionMetersPerSecond > threshold)) return 0;

  const ratio = threshold / frictionMetersPerSecond;

  return (
    surface.liftPerMeter *
    SALTATION *
    (densityKilogramsPerCubicMeter / STANDARD_GRAVITY) *
    frictionMetersPerSecond ** 3 *
    (1 - ratio) *
    (1 + ratio) ** 2
  );
};

/**
 * How much the outwash lifts in all, and from how far out.
 * @param flow The outwash
 * @param surface What the ground is made of
 * @param densityKilogramsPerCubicMeter The air
 * @param cumulative Filled with the share lifted inside each ring's outer
 *   edge, `LIFT_RINGS` of them
 * @returns Kilograms a second
 * @internal
 */
export const liftRings = (
  flow: Outwash,
  surface: RotorSurface,
  densityKilogramsPerCubicMeter: number,
  cumulative: Float64Array,
): number => {
  const width = ringWidth(flow);
  let total = 0;

  for (let ring = 0; ring < LIFT_RINGS; ring++) {
    const distance = (ring + 0.5) * width;

    total +=
      liftedFlux(
        frictionVelocity(flow, distance),
        surface,
        densityKilogramsPerCubicMeter,
      ) *
      2 *
      Math.PI *
      distance *
      width;
    cumulative[ring] = total;
  }

  if (total > 0) {
    for (let ring = 0; ring < LIFT_RINGS; ring++) cumulative[ring] /= total;
  }

  return total;
};

/**
 * How wide each ring of ground is, metres.
 * @param flow The outwash
 * @returns Metres
 * @hot
 * @internal
 */
export const ringWidth = (flow: Outwash): number =>
  (REACH_RADII * flow.radiusMeters) / LIFT_RINGS;

/**
 * How fast a grain falls through still air: Stokes' law, held back by the
 * wake a bigger one leaves, as Schiller and Naumann measured.
 * @param surface What it is
 * @param densityKilogramsPerCubicMeter The air
 * @returns Metres per second
 * @example
 * ```tsx
 * import { fallSpeed } from "@aeronautic/rotor/physics";
 * import { ROTOR_SURFACE } from "@aeronautic/rotor";
 *
 * console.log(fallSpeed(ROTOR_SURFACE.dust, 1.225)); // about 0.03
 * ```
 */
export const fallSpeed = (
  surface: RotorSurface,
  densityKilogramsPerCubicMeter: number,
): number => {
  const { grainMeters, grainKilogramsPerCubicMeter } = surface;
  const stokes =
    (grainKilogramsPerCubicMeter * STANDARD_GRAVITY * grainMeters ** 2) /
    (18 * AIR_VISCOSITY);
  let speed = stokes;

  for (let step = 0; step < 24; step++) {
    const reynolds =
      (densityKilogramsPerCubicMeter * speed * grainMeters) / AIR_VISCOSITY;

    // Half way each time, so it does not swing round the answer
    speed = (speed + stokes / (1 + 0.15 * reynolds ** 0.687)) / 2;
  }

  return speed;
};

/**
 * How much light a kilogram of grains stops: twice their shadow, as grains
 * far bigger than light's wavelength do.
 * @param surface What they are
 * @returns Square metres per kilogram
 * @example
 * ```tsx
 * import { grainExtinction } from "@aeronautic/rotor/physics";
 * import { ROTOR_SURFACE } from "@aeronautic/rotor";
 *
 * console.log(grainExtinction(ROTOR_SURFACE.dust)); // about 57
 * ```
 */
export const grainExtinction = ({
  grainMeters,
  grainKilogramsPerCubicMeter,
}: RotorSurface): number => 3 / (grainKilogramsPerCubicMeter * grainMeters);
