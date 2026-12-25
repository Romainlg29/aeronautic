import {
  SEA_LEVEL_KELVIN,
  SEA_LEVEL_PASCALS,
  speedOfSound,
} from "@aeronautic/core";

// What an airspeed indicator reads
// See docs/design/hud.md

const SEA_LEVEL_SOUND = speedOfSound(SEA_LEVEL_KELVIN);

/** Each round is several times nearer; this many leave under a millimetre a second. */
const SUPERSONIC_ROUNDS = 12;

/**
 * The pressure a pitot tube measures over the static one, as a share of the
 * static one: isentropic below the speed of sound, behind a normal shock
 * (Rayleigh's formula) above it.
 * @param mach The Mach number
 * @returns Impact pressure over static pressure
 * @example
 * ```tsx
 * import { impactPressureRatio } from "@aeronautic/hud/physics";
 *
 * impactPressureRatio(1); // 0.893
 * ```
 * @hot
 */
export const impactPressureRatio = (mach: number): number =>
  mach <= 1
    ? (1 + 0.2 * mach * mach) ** 3.5 - 1
    : (166.921_58 * mach ** 7) / (7 * mach * mach - 1) ** 2.5 - 1;

/**
 * The calibrated airspeed: what the pitot tube's pressure would mean at sea
 * level on a standard day. It is what a pilot flies by, and at altitude it is
 * well under the true airspeed.
 * @param mach The Mach number
 * @param pressurePascals The air's static pressure
 * @returns Metres a second
 * @example
 * ```tsx
 * import { calibratedAirspeed } from "@aeronautic/hud/physics";
 *
 * // Mach 0.8 at 11 km, where the true airspeed is 236 m/s
 * calibratedAirspeed(0.8, 22_632); // 136
 * ```
 * @hot
 */
export const calibratedAirspeed = (
  mach: number,
  pressurePascals: number,
): number => {
  const impact =
    (impactPressureRatio(mach) * pressurePascals) / SEA_LEVEL_PASCALS;
  const subsonic = Math.sqrt(5 * ((impact + 1) ** (2 / 7) - 1));

  if (subsonic <= 1) return subsonic * SEA_LEVEL_SOUND;

  // Rayleigh's formula, turned round: it has the speed on both sides
  let share = subsonic;

  for (let round = 0; round < SUPERSONIC_ROUNDS; round++) {
    share =
      0.881_285 *
      Math.sqrt((impact + 1) * (1 - 1 / (7 * share * share)) ** 2.5);
  }

  return share * SEA_LEVEL_SOUND;
};
