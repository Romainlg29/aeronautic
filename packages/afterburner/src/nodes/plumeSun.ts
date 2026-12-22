import type { FloatNode, Vector3Node } from "@aeronautic/core";
import {
  dot,
  float,
  pow,
  max,
  abs,
  select,
  sqrt,
  length,
  exp,
} from "three/tsl";
import { type PlumeFrame, PLUME_EPSILON } from "./plumeTypes";

// How strongly the particles scatter forward, Henyey and Greenstein's g
// Alumina a few microns across sends most of what it scatters onward
const SUN_FORWARD_SCATTER = 0.6;

// A thick cloud is never black on its shadowed side: light scattered many
// times leaks round. Stood in for by a share of the light let through a
// shadow a few times thinner
/** @internal */
export const SUN_MULTIPLE_SHARE = 0.3;

/** @internal */
export const SUN_MULTIPLE_THINNING = 0.25;

// The shallowest a ray toward the sun is allowed to cross the plume, as the
// sine of its angle to the axis. Shallower would run it down an endless plume
const SUN_MIN_SLANT = 0.2;

/**
 * How much of the sun's light scatters down a ray, against even scattering.
 * Henyey and Greenstein's phase function, times 4π.
 * @param direction The ray, from the camera, unit length
 * @param sun Toward the sun, unit length, in the same frame
 * @returns One for even scattering; more looking toward the sun, less away
 * @example
 * ```tsx
 * import { plumeSunPhase } from "@aeronautic/afterburner/nodes";
 * import { vec3 } from "three/tsl";
 *
 * const phase = plumeSunPhase(vec3(1, 0, 0), vec3(0, 1, 0));
 *
 * console.log(phase);
 * ```
 */
export const plumeSunPhase = (
  direction: Vector3Node,
  sun: Vector3Node,
): FloatNode => {
  const asymmetry = SUN_FORWARD_SCATTER;

  // Light runs from the sun along -sun, and on to the camera along -direction
  const cosine = dot(direction, sun);
  const denominator = float(1 + asymmetry * asymmetry).sub(
    cosine.mul(2 * asymmetry),
  );

  return float(1 - asymmetry * asymmetry).div(pow(max(denominator, 1e-4), 1.5));
};

/**
 * The complementary error function, to about 1e-3.
 * Abramowitz and Stegun's 7.1.27, mirrored for negative arguments.
 * @param x The argument
 * @returns erfc(x), 0 to 2
 */
const erfc = (x: FloatNode): FloatNode => {
  const magnitude = abs(x);

  const series = magnitude
    .mul(0.078108)
    .add(0.000972)
    .mul(magnitude)
    .add(0.230389)
    .mul(magnitude)
    .add(0.278393)
    .mul(magnitude)
    .add(1);

  const squared = series.mul(series);
  const tail = float(1).div(squared.mul(squared));

  return select(x.lessThan(0), float(2).sub(tail), tail);
};

/**
 * How much the plume shades one point of itself from the sun.
 *
 * Locally the plume is a cylinder of gas whose extinction falls off across it
 * as a Gaussian in its half-width. The optical depth from a point out to the
 * sun through such a cylinder has a closed form, in the error function, so the
 * shadow costs a handful of operations rather than a second march.
 * @param frame Where the point is
 * @param axis Extinction per metre on the axis at this station, per primary
 * @param sun Toward the sun, unit length, in the nozzle's frame
 * @returns The optical depth to the sun, per primary
 * @example
 * ```tsx
 * import { type PlumeFrame, plumeSunDepth } from "@aeronautic/afterburner/nodes";
 * import { vec3 } from "three/tsl";
 *
 * declare const frame: PlumeFrame;
 *
 * const depth = plumeSunDepth(frame, vec3(0.2), vec3(0, 1, 0));
 *
 * console.log(depth);
 * ```
 */
export const plumeSunDepth = (
  frame: PlumeFrame,
  axis: Vector3Node,
  sun: Vector3Node,
): Vector3Node => {
  const width = max(frame.halfWidth, PLUME_EPSILON);

  // 2^-(r/r½)² as e^-k r²
  const k = float(Math.LN2).div(width.mul(width));
  const rootKelvin = sqrt(k);

  // Across the axis: how far the point is, and how fast the ray leaves it
  const across = sun.yz;
  const slant = length(across);
  const heading = across.div(max(slant, PLUME_EPSILON));

  // How far along the ray's track across the plume the point already is, and
  // how close that track passes to the axis
  const ahead = dot(frame.lateral, heading);
  const miss = max(dot(frame.lateral, frame.lateral).sub(ahead.mul(ahead)), 0);

  const crossing = exp(k.mul(miss).negate())
    .mul(Math.sqrt(Math.PI) / 2)
    .div(rootKelvin)
    .mul(erfc(ahead.mul(rootKelvin)))
    .div(max(slant, SUN_MIN_SLANT));

  return axis.mul(crossing) as unknown as Vector3Node;
};
