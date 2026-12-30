import type { Vector3Like } from "three";

const { fround, PI, sqrt } = Math;

/** How much each shape of light counts, from the second order on */
const DIAGONAL = 3.75;
const POLAR = 5;
const ONCE_AROUND = 4 * PI;

/** How many numbers say what light comes from where. */
export const COEFFICIENTS = 9;

/** What light there is about an aircraft, and what is behind it. */
export type VisualSurroundings = {
  /**
   * The way to the sun, or to the moon, in the aircraft's own frame: nose to -Z
   * and +Y up. Of any length but zero
   */
  toSun: Vector3Like;

  /** The way to the zenith, in the same frame. Of any length but zero */
  up: Vector3Like;

  /**
   * What falls on a plate that faces the sun, 100,000 lx by default as when it
   * is high in a clear sky. 0 when it is down or behind clouds
   */
  sunLux?: number;

  /** How bright the sky is on average, 5000 cd/m² by default */
  skyNits?: number;

  /**
   * How bright the ground, the sea or the clouds below are, 3000 cd/m² by
   * default
   */
  groundNits?: number;

  /**
   * How bright what is behind the aircraft is where the eye looks, cd/m². The
   * sky's by default
   */
  backgroundNits?: number;
};

/** `VisualSurroundings` made ready for `VisualSignature.look`. */
export type VisualLight = {
  /** What comes from where, as spherical harmonics up to the second order */
  coefficients: Float64Array;

  /** How bright what is behind the aircraft is, cd/m² */
  backgroundNits: number;
};

const createLight = (): VisualLight => ({
  coefficients: new Float64Array(COEFFICIENTS),
  backgroundNits: 0,
});

/** @hot */
const lengthOf = (x: number, y: number, z: number): number =>
  sqrt(x * x + y * y + z * z);

/**
 * The light an aircraft flies in, for `VisualSignature.look`. It is the same
 * whoever looks: once a frame does.
 * @param surroundings Where the sun and the zenith are, in the aircraft's own
 *   frame, and how bright each thing is. A clear day's by default
 * @param target Where to write it. Pass your own in a frame, as the default is
 *   a new object
 * @returns The target
 * @example
 * ```ts
 * import { visualLight } from "@aeronautic/signatures";
 * import { Vector3 } from "three";
 *
 * // Level, with the sun ahead and high
 * export const light = visualLight({
 *   toSun: new Vector3(0, 1, -1),
 *   up: new Vector3(0, 1, 0),
 * });
 * ```
 * @hot
 */
export const visualLight = (
  surroundings: Readonly<VisualSurroundings>,
  target: VisualLight = createLight(),
): VisualLight => {
  // The Rust reader's `Surroundings::light` has these operations in this order,
  // in the files' frame: x aft, y up, z along the left wing
  const { toSun, up } = surroundings;
  const sunLux = surroundings.sunLux ?? 100_000;
  const skyNits = surroundings.skyNits ?? 5000;
  const groundNits = surroundings.groundNits ?? 3000;
  const { coefficients } = target;
  const sunAft = fround(toSun.z);
  const sunUp = fround(toSun.y);
  const sunLeft = -fround(toSun.x);
  const toSunLength = lengthOf(sunAft, sunUp, sunLeft);
  const x = sunAft / toSunLength;
  const y = sunUp / toSunLength;
  const z = sunLeft / toSunLength;
  const upAft = fround(up.z);
  const upUp = fround(up.y);
  const upLeft = -fround(up.x);
  const upLength = lengthOf(upAft, upUp, upLeft);
  const lean = (skyNits - groundNits) * 0.75;
  const first = 3 * sunLux;
  const diagonal = DIAGONAL * sunLux;

  coefficients[0] = sunLux / ONCE_AROUND + (skyNits + groundNits) * 0.5;
  coefficients[1] = (first * x) / ONCE_AROUND + lean * (upAft / upLength);
  coefficients[2] = (first * y) / ONCE_AROUND + lean * (upUp / upLength);
  coefficients[3] = (first * z) / ONCE_AROUND + lean * (upLeft / upLength);
  coefficients[4] = (diagonal * (2 * x * y)) / ONCE_AROUND;
  coefficients[5] = (diagonal * (2 * y * z)) / ONCE_AROUND;
  coefficients[6] = (diagonal * (2 * x * z)) / ONCE_AROUND;
  coefficients[7] = (diagonal * (x * x - y * y)) / ONCE_AROUND;
  coefficients[8] = (POLAR * sunLux * (1.5 * z * z - 0.5)) / ONCE_AROUND;
  target.backgroundNits = surroundings.backgroundNits ?? skyNits;

  return target;
};
