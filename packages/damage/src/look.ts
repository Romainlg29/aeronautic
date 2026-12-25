/** A colour, linear red, green and blue. */
type Rgb = readonly [number, number, number];

/**
 * How the fire and the smoke look. Every default is chosen by eye.
 */
export type PuffLook = {
  /** The fire's colour, linear. Its core is paler and its edges redder */
  fireColor: Rgb;

  /** How bright the fire's core is, in the scene's units: over 1 it blooms */
  fireBrightness: number;

  /** The fresh smoke's colour, linear: how much light it gives back */
  smokeColor: Rgb;

  /** The colour the smoke fades to as it thins, linear */
  fadedSmokeColor: Rgb;

  /** How much the smoke hides, 0 none to 1 */
  smokeOpacity: number;

  /** Which way the sunlight comes from, in world space: towards the sun */
  sunDirection: Rgb;

  /** The sun's colour, linear, and brightness, in the scene's light units */
  sunColor: Rgb;
  sunIntensity: number;

  /** The sky's light, the same from every direction, as the sun's */
  skyColor: Rgb;
  skyIntensity: number;

  /**
   * How strongly the fire lights the scene round it, three's point light in
   * candela. The `quality` says how many lights there are
   */
  lightIntensity: number;
};

/**
 * An orange fire and dark smoke, in the daylight the contrails default to.
 * @returns A new look
 * @internal
 */
export const defaultPuffLook = (): PuffLook => ({
  fireColor: [1, 0.27, 0.035],
  fireBrightness: 6,
  smokeColor: [0.045, 0.042, 0.04],
  fadedSmokeColor: [0.24, 0.235, 0.23],
  smokeOpacity: 1,
  sunDirection: [0.4, 0.8, 0.3],
  sunColor: [1, 0.96, 0.9],
  sunIntensity: 3,
  skyColor: [0.55, 0.68, 0.9],
  skyIntensity: 1,
  lightIntensity: 1,
});
