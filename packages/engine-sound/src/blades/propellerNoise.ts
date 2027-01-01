import { besselFunction } from "./besselFunction";
import {
  BLADE_HARMONICS,
  type BladeNoise,
  type BladeNoiseAir,
  type BladeNoiseDirection,
  type TurningBlades,
} from "./bladeNoiseTypes";
import { bladeRush } from "./bladeRush";

// A propeller's tone: Gutin's, in flight as Garrick and Watkins have it
// See docs/design/engine-sound.md, "Blades"

/** The ring the blades' load is taken to be on, as a share of the radius */
const LOADED_RADIUS = 0.8;

const REFERENCE_PASCALS = 2e-5;

/** The series holds under this, times its order: a tip just under sonic */
const FASTEST_ARGUMENT = 0.98;

/**
 * Work out what a propeller sounds like in one direction, one metre from it.
 * @param propeller Its blades, and what they push with
 * @param air The air, and how fast it flies along its axis
 * @param direction Where it is heard from
 * @param target Where to write it
 * @returns `target`
 * @hot
 * @example
 * ```tsx
 * import { createBladeNoise, propellerNoise } from "@aeronautic/engine-sound/physics";
 *
 * // A light aircraft's, from abeam
 * const noise = propellerNoise(
 *   {
 *     radiusMeters: 0.95,
 *     blades: 2,
 *     chordMeters: 0.14,
 *     rotorSpeedRadiansPerSecond: 262,
 *     thrustNewtons: 1900,
 *     shaftPowerWatts: 119_000,
 *   },
 *   {
 *     densityKilogramsPerCubicMeter: 1.225,
 *     soundMetersPerSecond: 340,
 *     airspeedMetersPerSecond: 50,
 *   },
 *   { axisCosine: 0, flightCosine: 0 },
 *   createBladeNoise(),
 * );
 *
 * console.log(noise.harmonicDecibels[0]);
 * ```
 */
export const propellerNoise = (
  propeller: TurningBlades,
  air: BladeNoiseAir,
  direction: BladeNoiseDirection,
  target: BladeNoise,
): BladeNoise => {
  const { blades, rotorSpeedRadiansPerSecond: turning } = propeller;
  const sound = air.soundMetersPerSecond;
  const passing = blades * turning;
  const ring = LOADED_RADIUS * propeller.radiusMeters;

  bladeRush(propeller, air, direction, target);

  if (!(passing > 0)) {
    target.harmonicDecibels.fill(-Infinity);

    return target;
  }

  const ahead = direction.axisCosine;
  const aside = Math.sqrt(Math.max(1 - ahead * ahead, 0));

  // Flying to the listener squeezes what it sends
  const squeezed = Math.max(
    1 - (air.airspeedMetersPerSecond / sound) * direction.flightCosine,
    0.1,
  );
  const thrust = (propeller.thrustNewtons * ahead) / squeezed;
  const torque =
    (propeller.shaftPowerWatts * sound) / (turning * turning * ring * ring);
  const force = Math.abs(thrust - torque);
  const reached = Math.min(
    ((turning * ring) / sound) * (aside / squeezed),
    FASTEST_ARGUMENT,
  );

  for (let index = 0; index < BLADE_HARMONICS; index++) {
    const order = (index + 1) * blades;
    const pascals =
      (((order * turning) / (2 * Math.PI * sound * squeezed)) *
        force *
        Math.abs(besselFunction(order, order * reached))) /
      Math.SQRT2;

    target.harmonicDecibels[index] =
      pascals > 0 ? 20 * Math.log10(pascals / REFERENCE_PASCALS) : -Infinity;
  }

  return target;
};
