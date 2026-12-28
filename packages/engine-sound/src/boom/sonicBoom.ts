import { AIR_GAMMA } from "@aeronautic/core";
import type { EngineSoundAirframe } from "./boomOptions";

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
};

/** The two shocks of a sonic boom, the pressure falling evenly between. */
export type SonicBoom = {
  overpressurePascals: number;
  durationSeconds: number;
};

/**
 * The most the airframe's disturbance adds up to along it: Whitham's F
 * function, integrated. Its volume swells and shrinks as a parabola's, and
 * its lift grows smoothly from nose to tail.
 */
const disturbance = (
  { lengthMeters, crossSectionSquareMeters }: EngineSoundAirframe,
  liftArea: number,
): number => {
  const scale = 1 / (2 * Math.PI * Math.sqrt(lengthMeters));
  const volume = 16 * crossSectionSquareMeters * scale;
  const lift = 6 * liftArea * scale;

  // At a share y of the length it is first y^1.5 + second y^2.5 + third y^3.5
  const first = (8 / 3) * volume + (4 / 3) * lift;
  const second = -(32 / 5) * volume - (16 / 15) * lift;
  const third = (128 / 35) * volume;

  // Highest where the slope, 1.5 first + 2.5 second y + 3.5 third y², is none
  const half = -1.25 * second;
  const root = Math.sqrt(Math.max(half * half - 5.25 * first * third, 0));
  const share = Math.min((1.5 * first) / (half + root), 1);

  return share ** 1.5 * (first + share * (second + share * third));
};

/**
 * The sonic boom of an aircraft flying straight, away from the ground.
 *
 * Far off it is Whitham's N wave, which weakens as the distance to the power
 * three quarters and grows longer. Near, it starts as long as the aircraft.
 * @param airframe The aircraft's size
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
  const { pressurePascals, heardPressurePascals } = flight;
  const mach = Math.max(flight.mach, LEAST_MACH);
  const speed = mach * flight.soundMetersPerSecond;
  const aircraftSeconds = airframe.lengthMeters / speed;

  if (flight.mach <= 1) {
    return { overpressurePascals: 0, durationSeconds: aircraftSeconds };
  }

  const beta = Math.sqrt(mach * mach - 1);
  const miss = Math.max(flight.missMeters, 1);
  const liftArea =
    (beta * Math.max(flight.liftNewtons, 0)) /
    (AIR_GAMMA * pressurePascals * mach * mach);
  const strength = disturbance(airframe, liftArea);
  const steepening = ((AIR_GAMMA + 1) * mach ** 4) / (Math.SQRT2 * beta ** 1.5);
  const farPascals =
    ((2 ** 0.25 * AIR_GAMMA) / Math.sqrt(AIR_GAMMA + 1)) *
    beta ** 0.25 *
    Math.sqrt(strength) *
    miss ** -0.75 *
    Math.sqrt(pressurePascals * heardPressurePascals);
  const farSeconds =
    (2 * Math.sqrt(2 * steepening * strength) * miss ** 0.25) / speed;

  // An N wave ages so: its length squared grows evenly, its impulse is kept
  const durationSeconds = Math.sqrt(farSeconds ** 2 + aircraftSeconds ** 2);

  return {
    overpressurePascals: (farPascals * farSeconds) / durationSeconds,
    durationSeconds,
  };
};
