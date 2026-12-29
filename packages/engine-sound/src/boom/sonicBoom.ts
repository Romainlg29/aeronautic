import { AIR_GAMMA } from "@aeronautic/core";
import type { EngineSoundAirframe } from "./boomOptions";
import { type BoomShape, hearShape, plainShape } from "./boomShape";
import { ageSignature, type BoomSignature } from "./boomSignature";

// How strong a sonic boom is, and how long: Whitham's theory
// See docs/design/engine-sound.md, "The sonic boom"

/** Nearer Mach one than this the theory's shocks stand infinitely long. */
const LEAST_MACH = 1.05;

/** What a sonic boom depends on, besides the airframe. */
export type BoomFlight = {
  mach: number;

  /** The air's pressure and speed of sound at the aircraft */
  pressurePascals: number;
  soundMetersPerSecond: number;

  /** The air's pressure where it is heard */
  heardPressurePascals: number;

  /** How far the listener is from the line flown, at its nearest */
  missMeters: number;

  /** The lift towards the listener: the weight, below a level aircraft */
  liftNewtons: number;

  /** Where the listener is round the aircraft: 0, by default, is below it */
  directionRadians?: number;
};

/** The two shocks of a sonic boom: how strong, and how far apart. */
export type SonicBoom = {
  overpressurePascals: number;
  durationSeconds: number;
};

/** A boom with its whole pressure wave. @internal */
export type ShapedBoom = SonicBoom & {
  signature: BoomSignature;

  /** How fast the wave goes by */
  metersPerSecond: number;
};

/**
 * The whole pressure wave of an aircraft flying straight faster than sound:
 * Whitham's, of the areas its volume and its lift add up to.
 * @param shape The aircraft
 * @param flight How it flies, and where the listener is
 * @returns The boom
 * @internal
 */
export const shapedBoom = (
  shape: BoomShape,
  flight: Required<BoomFlight>,
): ShapedBoom => {
  const { pressurePascals, heardPressurePascals } = flight;
  const mach = Math.max(flight.mach, LEAST_MACH);
  const metersPerSecond = mach * flight.soundMetersPerSecond;
  const beta = Math.sqrt(mach * mach - 1);
  const miss = Math.max(flight.missMeters, 1);
  const liftArea =
    (beta * flight.liftNewtons) / (AIR_GAMMA * pressurePascals * mach * mach);
  const heard = hearShape(shape, mach, flight.directionRadians, liftArea);
  const steepening = ((AIR_GAMMA + 1) * mach ** 4) / (Math.SQRT2 * beta ** 1.5);
  const signature = ageSignature(heard, steepening * Math.sqrt(miss));

  return {
    overpressurePascals:
      ((signature.peak * AIR_GAMMA * mach * mach) /
        Math.sqrt(2 * beta * miss)) *
      Math.sqrt(pressurePascals * heardPressurePascals),
    durationSeconds:
      (signature.rearMeters - signature.frontMeters) / metersPerSecond,
    signature,
    metersPerSecond,
  };
};

/**
 * The sonic boom of an aircraft flying straight, away from the ground.
 *
 * Far off it is Whitham's N wave, which weakens as the distance to the power
 * three quarters and grows longer. Near, it is as long as the aircraft, and
 * each part of it that pushes the air aside has a shock of its own.
 * @param airframe The aircraft's size, or its shape
 * @param flight How it flies, and where the listener is
 * @returns Its strength and its length. No strength at Mach one and under
 * @example
 * ```tsx
 * import { sonicBoom } from "@aeronautic/engine-sound/physics";
 *
 * // Concorde, at Mach 2 and 16 km. The ground doubles it
 * const { overpressurePascals } = sonicBoom(
 *   { lengthMeters: 62, crossSectionSquareMeters: 16, massKilograms: 130_000 },
 *   {
 *     mach: 2,
 *     pressurePascals: 10_500,
 *     soundMetersPerSecond: 295,
 *     heardPressurePascals: 101_325,
 *     missMeters: 15_850,
 *     liftNewtons: 1.28e6,
 *   },
 * );
 *
 * console.log(overpressurePascals); // 37
 * ```
 */
export const sonicBoom = (
  airframe: EngineSoundAirframe,
  flight: BoomFlight,
): SonicBoom => {
  if (flight.mach <= 1) {
    const speed = LEAST_MACH * flight.soundMetersPerSecond;

    return {
      overpressurePascals: 0,
      durationSeconds: airframe.lengthMeters / speed,
    };
  }

  const { overpressurePascals, durationSeconds } = shapedBoom(
    airframe.shape ?? plainShape(airframe),
    { directionRadians: 0, ...flight },
  );

  return { overpressurePascals, durationSeconds };
};
