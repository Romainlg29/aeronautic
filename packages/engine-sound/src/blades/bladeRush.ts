import type {
  BladeNoise,
  BladeNoiseAir,
  BladeNoiseDirection,
  TurningBlades,
} from "./bladeNoiseTypes";

// The rush of the air off the blades, and what it is made of
// See docs/design/engine-sound.md, "Blades"

/** Its level when each of its terms is one: NASA TM 80200's equation 8 */
const RUSH_DECIBELS = 130;

/** The blades' mean lift coefficient that level is for */
const USUAL_LIFT = 0.4;

/** What is left of it in the disc's own plane */
const IN_PLANE = 0.1;

/** Lighter than this the formula's peak climbs without end */
const LEAST_NEWTONS = 100;

/**
 * Work out the rush, and the blades' passing. It is written for helicopters'
 * rotors, and used for propellers too.
 * @hot
 * @internal
 */
export const bladeRush = (
  turning: TurningBlades,
  air: BladeNoiseAir,
  direction: BladeNoiseDirection,
  target: BladeNoise,
) => {
  const speed = turning.rotorSpeedRadiansPerSecond;
  const tip = speed * turning.radiusMeters;
  const area = turning.blades * turning.chordMeters * turning.radiusMeters;
  const thrust = Math.abs(turning.thrustNewtons);

  target.passingHertz = (turning.blades * speed) / (2 * Math.PI);

  // A blade's speed squared, meaned from the hub to the tip, is a third of it
  const lift =
    (6 * thrust) /
    Math.max(air.densityKilogramsPerCubicMeter * area * tip * tip, 1e-6);
  const cosine = direction.axisCosine;

  target.rushDecibels =
    tip > 0 && thrust > 0
      ? RUSH_DECIBELS +
        60 * Math.log10(tip / air.soundMetersPerSecond) +
        10 * Math.log10(area * (cosine * cosine + IN_PLANE)) +
        10 * Math.log10(lift / USUAL_LIFT)
      : -Infinity;
  target.rushHertz = Math.max(
    942 + 2.448 * tip - 240 * Math.log10(Math.max(thrust, LEAST_NEWTONS)),
    100,
  );
};

/** Schlegel's third octaves, from a thirty-second of the peak up in octaves */
const BANDS = [
  -29, -24.5, -19.5, -15.3, -11.7, -7.5, -11.5, -12.1, -16.5, -17, -21.8, -26.4,
  -30,
];
const PEAK_BAND = 5;

/** Out of the table it goes on falling as it did at its ends, decibels */
const FALL_PER_OCTAVE = 4.5;

/**
 * The rush's spectrum, Schlegel's, as in NASA TM 80200.
 * @param ratio The frequency over the peak's
 * @returns Power per hertz, one at the peak
 * @example
 * ```tsx
 * import { rushSpectrum } from "@aeronautic/engine-sound/physics";
 *
 * console.log(rushSpectrum(1)); // 1
 * ```
 */
export const rushSpectrum = (ratio: number): number => {
  const at = Math.log2(Math.max(ratio, 1e-6)) + PEAK_BAND;
  const last = BANDS.length - 1;
  const held = Math.min(Math.max(at, 0), last);
  const from = Math.min(Math.floor(held), last - 1);
  const level =
    BANDS[from] +
    (BANDS[from + 1] - BANDS[from]) * (held - from) -
    FALL_PER_OCTAVE * Math.abs(at - held) -
    BANDS[PEAK_BAND];

  // A third octave is as wide as it is high
  return 10 ** (level / 10) / Math.max(ratio, 1e-6);
};
