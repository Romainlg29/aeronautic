import { STANDARD_GRAVITY } from "@aeronautic/core";

// The water a tire throws up
// See docs/design/tires.md

const WATER_DENSITY = 1000;

/** Water's surface tension against air at 15 °C, N/m */
const SURFACE_TENSION = 0.0735;

/** The Weber number a drop breaks up past */
const CRITICAL_WEBER = 12;

/** Falling drops larger than this break up by themselves */
const LARGEST_DROP_METERS = 5e-3;

/** Air's viscosity at 15 °C, Pa·s */
const AIR_VISCOSITY = 1.8e-5;

/** The share of its speed over the ground a tire throws the water at */
const LAUNCH_SHARE = 0.3;

// The wave's angle over the ground: 40° slow, down to 20° at hydroplaning
const STEEPEST_RADIANS = (40 * Math.PI) / 180;
const SHALLOWEST_RADIANS = (20 * Math.PI) / 180;

/**
 * The water a tire pushes out of its track for each metre it rolls.
 * @param waterDepthMeters The water standing on the runway
 * @param widthMeters The tire's width
 * @returns kg/m
 * @example
 * ```tsx
 * import { waterDisplaced } from "@aeronautic/tires/physics";
 *
 * console.log(waterDisplaced(3e-3, 0.3)); // 0.9 kg a metre
 * ```
 */
export const waterDisplaced = (
  waterDepthMeters: number,
  widthMeters: number,
): number =>
  WATER_DENSITY * Math.max(waterDepthMeters, 0) * Math.max(widthMeters, 0);

/**
 * How fast the water leaves a tire. It grows with the speed until the tire
 * hydroplanes, and no more.
 * @param speedMetersPerSecond The ground speed
 * @param liftOffMetersPerSecond From `hydroplaningSpeed`
 * @returns m/s
 * @example
 * ```tsx
 * import { sprayLaunchSpeed } from "@aeronautic/tires/physics";
 *
 * console.log(sprayLaunchSpeed(50, 66)); // 15 m/s
 * ```
 */
export const sprayLaunchSpeed = (
  speedMetersPerSecond: number,
  liftOffMetersPerSecond: number,
): number =>
  LAUNCH_SHARE * Math.min(speedMetersPerSecond, liftOffMetersPerSecond);

/**
 * How steeply the water leaves a tire: 40° rolling slowly, down to 20° as it
 * starts to hydroplane.
 * @param speedMetersPerSecond The ground speed
 * @param liftOffMetersPerSecond From `hydroplaningSpeed`
 * @returns Radians over the ground
 * @example
 * ```tsx
 * import { sprayElevation } from "@aeronautic/tires/physics";
 *
 * console.log(sprayElevation(66, 66)); // 0.35 rad
 * ```
 */
export const sprayElevation = (
  speedMetersPerSecond: number,
  liftOffMetersPerSecond: number,
): number =>
  STEEPEST_RADIANS +
  (SHALLOWEST_RADIANS - STEEPEST_RADIANS) *
    Math.min(speedMetersPerSecond / Math.max(liftOffMetersPerSecond, 1e-6), 1);

/**
 * The largest drop that holds together in an airstream: past a Weber number of
 * twelve the air tears it.
 * @param speedMetersPerSecond How fast the air passes it
 * @param airDensityKilogramsPerCubicMeter The air's density
 * @returns Its diameter, metres
 * @example
 * ```tsx
 * import { dropDiameter } from "@aeronautic/tires/physics";
 *
 * console.log(dropDiameter(20, 1.225)); // 1.8 mm
 * ```
 */
export const dropDiameter = (
  speedMetersPerSecond: number,
  airDensityKilogramsPerCubicMeter: number,
): number =>
  Math.min(
    (CRITICAL_WEBER * SURFACE_TENSION) /
      Math.max(
        airDensityKilogramsPerCubicMeter * speedMetersPerSecond ** 2,
        1e-9,
      ),
    LARGEST_DROP_METERS,
  );

/** Schiller and Naumann's drag on a sphere, as a drag coefficient */
const sphereDrag = (reynolds: number) =>
  reynolds > 1000 ? 0.44 : (24 / reynolds) * (1 + 0.15 * reynolds ** 0.687);

/**
 * How fast a drop falls, once its drag holds its weight.
 * @param diameterMeters The drop's
 * @param airDensityKilogramsPerCubicMeter The air's density
 * @returns m/s
 * @example
 * ```tsx
 * import { dropFallSpeed } from "@aeronautic/tires/physics";
 *
 * console.log(dropFallSpeed(1e-3, 1.225)); // about 4 m/s
 * ```
 */
export const dropFallSpeed = (
  diameterMeters: number,
  airDensityKilogramsPerCubicMeter: number,
): number => {
  let speed = 1;

  // The drag depends on the speed, gently: it settles in a few rounds
  for (let round = 0; round < 30; round++) {
    const reynolds =
      (airDensityKilogramsPerCubicMeter * speed * diameterMeters) /
      AIR_VISCOSITY;

    speed = Math.sqrt(
      (4 * STANDARD_GRAVITY * diameterMeters * WATER_DENSITY) /
        (3 * sphereDrag(reynolds) * airDensityKilogramsPerCubicMeter),
    );
  }

  return speed;
};

/**
 * The shadow a kilogram of drops casts, twice over: they stop the light they
 * catch, and bend as much again out of the way.
 * @param diameterMeters The drops'
 * @returns m²/kg
 * @example
 * ```tsx
 * import { dropExtinction } from "@aeronautic/tires/physics";
 *
 * console.log(dropExtinction(1e-3)); // 3 m²/kg
 * ```
 */
export const dropExtinction = (diameterMeters: number): number =>
  3 / (WATER_DENSITY * diameterMeters);
