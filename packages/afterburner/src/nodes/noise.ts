import {
  hashCell,
  valueNoise,
  type FloatNode,
  type Vector2Node,
  type Vector3Node,
} from "@aeronautic/core";
import type { Data3DTexture } from "three";
import { Fn, float, mix, texture3D, vec3 } from "three/tsl";
import { NOISE_VOLUME_PERIOD, getNoiseVolume } from "../noiseVolume";

// The noise the plume is made of, as TSL
// See docs/design/afterburner.md

// Folded in JavaScript, so the octave count is compiled into the shader
// An octave is eight hashes, so this is the one number that sets what a near
// fragment costs. Two is a plume; three is for a screenshot
/**
 * A few octaves of value noise, summed.
 * @param point Where to sample it
 * @param octaves How many, 1 to 3
 * @returns Noise in [0, 1]
 * @example
 * ```tsx
 * import { turbulence } from "@aeronautic/afterburner/nodes";
 * import { positionWorld } from "three/tsl";
 *
 * const smoke = turbulence(positionWorld.mul(4), 3);
 *
 * console.log(smoke);
 * ```
 */
export const turbulence = (point: Vector3Node, octaves = 2): FloatNode => {
  let eddies = valueNoise(point);

  if (octaves > 1) {
    eddies = eddies.mul(0.65).add(valueNoise(point.mul(2.17)).mul(0.35));
  }

  if (octaves > 2) {
    eddies = eddies.mul(0.78).add(valueNoise(point.mul(4.63)).mul(0.22));
  }

  return eddies;
};

/**
 * Gradient noise from the baked volume: one filtered fetch.
 *
 * Sampled with an explicit level, so it is safe anywhere, a march loop's
 * non-uniform control flow included. One unit of `point` is one noise cell,
 * as it is for `valueNoise`.
 * @param point Where to sample it
 * @param volume The volume, `getNoiseVolume()` by default
 * @returns Noise in [0, 1], with value noise's mean and spread
 * @example
 * ```tsx
 * import { volumeNoise } from "@aeronautic/afterburner/nodes";
 * import { positionWorld } from "three/tsl";
 *
 * const eddy = volumeNoise(positionWorld.mul(4));
 *
 * console.log(eddy);
 * ```
 */
export const volumeNoise = (
  point: Vector3Node,
  volume: Data3DTexture = getNoiseVolume(),
): FloatNode =>
  texture3D(volume, point.div(NOISE_VOLUME_PERIOD), float(0))
    .r as unknown as FloatNode;

/**
 * A few octaves of the baked noise, summed: one fetch an octave.
 * @param point Where to sample it
 * @param octaves How many, 1 to 3
 * @param volume The volume, `getNoiseVolume()` by default
 * @returns Noise in [0, 1]
 * @example
 * ```tsx
 * import { volumeTurbulence } from "@aeronautic/afterburner/nodes";
 * import { positionWorld } from "three/tsl";
 *
 * const eddies = volumeTurbulence(positionWorld.mul(4), 3);
 *
 * console.log(eddies);
 * ```
 */
export const volumeTurbulence = (
  point: Vector3Node,
  octaves = 2,
  volume: Data3DTexture = getNoiseVolume(),
): FloatNode => {
  let eddies = volumeNoise(point, volume);

  // Each octave shifted off the last, so their tiles do not line up
  if (octaves > 1) {
    eddies = eddies
      .mul(0.65)
      .add(
        volumeNoise(point.mul(2.17).add(vec3(5.3, 1.7, 9.1)), volume).mul(0.35),
      );
  }

  if (octaves > 2) {
    eddies = eddies
      .mul(0.78)
      .add(
        volumeNoise(point.mul(4.63).add(vec3(2.9, 7.1, 3.7)), volume).mul(0.22),
      );
  }

  return eddies;
};

// One dimensional value noise strays 0.25 from its mean, the volume 0.184
const WANDER_GRADE = 0.25 / 0.184;

/**
 * Two independent curves of one dimensional noise from the baked volume, for
 * something that only varies along the plume: one fetch for both, against
 * wanderNoise's four hashes.
 *
 * Read down a line slanted across the volume, so it does not repeat with the
 * tile, and graded to wanderNoise's spread.
 * @param along Where to sample it
 * @param seed Which pair of curves to sample
 * @param volume The volume, `getNoiseVolume()` by default
 * @returns Two curves, each about 0.5 with wanderNoise's spread
 * @example
 * ```tsx
 * import { volumeWander } from "@aeronautic/afterburner/nodes";
 * import { positionWorld, float } from "three/tsl";
 *
 * const sway = volumeWander(positionWorld.x, float(7));
 *
 * console.log(sway);
 * ```
 */
export const volumeWander = (
  along: FloatNode,
  seed: FloatNode,
  volume: Data3DTexture = getNoiseVolume(),
): Vector2Node =>
  (
    texture3D(
      volume,
      vec3(along, seed.add(along.mul(0.37)), 0.37).div(NOISE_VOLUME_PERIOD),
      float(0),
    ).rg as unknown as Vector2Node
  )
    .sub(0.5)
    .mul(WANDER_GRADE)
    .add(0.5);

// Two hashes rather than the eight a 3D lookup costs
// And the right shape as well as the cheap one: a whip moves a cross-section
/**
 * One dimensional value noise, for something that only varies along the plume.
 * @param along Where to sample it
 * @param seed Which of the independent curves to sample
 * @returns Noise in [0, 1]
 */
export const wanderNoise = /*@__PURE__*/ Fn(
  ([along, seed]: [FloatNode, FloatNode]) => {
    const cell = along.floor().toVar();
    const offset = along.fract();

    const eased = offset.mul(offset).mul(offset.mul(-2).add(3));

    return mix(
      hashCell(vec3(cell, seed, 0)),
      hashCell(vec3(cell.add(1), seed, 0)),
      eased,
    );
  },
).setLayout({
  name: "afterburner_wander_noise",
  type: "float",
  inputs: [
    { name: "along", type: "float" },
    { name: "seed", type: "float" },
  ],
}) as unknown as (
  along: FloatNode | number,
  seed: FloatNode | number,
) => FloatNode;

/**
 * Value noise centred on zero, in [-1, 1].
 * @param noise Noise in [0, 1]
 * @returns The same, signed
 * @example
 * ```tsx
 * import { signed, turbulence } from "@aeronautic/afterburner/nodes";
 * import { positionWorld } from "three/tsl";
 *
 * const push = signed(turbulence(positionWorld));
 *
 * console.log(push);
 * ```
 */
export const signed = (noise: FloatNode): FloatNode => noise.sub(0.5).mul(2);
