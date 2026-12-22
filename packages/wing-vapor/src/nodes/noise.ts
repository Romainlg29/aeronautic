import { valueNoise, type FloatNode, type Vector3Node } from "@aeronautic/core";
import { vec3 } from "three/tsl";

// The noise the moisture is patchy with, as TSL
// See docs/design/wing-vapor.md

/**
 * Two octaves of value noise, centred on zero.
 * @param point Where to sample it
 * @returns Noise in about [-1, 1]
 * @example
 * ```tsx
 * import { patchiness } from "@aeronautic/wing-vapor/nodes";
 * import { positionWorld } from "three/tsl";
 *
 * const moisture = patchiness(positionWorld.mul(0.2));
 *
 * console.log(moisture);
 * ```
 */
export const patchiness = (point: Vector3Node): FloatNode =>
  valueNoise(point)
    .mul(0.65)
    .add(valueNoise(point.mul(2.37).add(vec3(5.2, 1.3, 7.7))).mul(0.35))
    .sub(0.5)
    .mul(2.4);
