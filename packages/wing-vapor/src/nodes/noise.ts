import type { FloatNode, Vector3Node } from "@aeronautic/core";
import { float, texture3D, vec3 } from "three/tsl";
import { getLatticeVolume, LATTICE_CELLS } from "../latticeVolume";

// The noise the moisture is patchy with, as TSL
// See docs/design/wing-vapor.md

/**
 * Core's `valueNoise` in one look at a texture, rather than eight hashes: the
 * filter mixes the cell's corners, eased first as the noise eases them. It
 * repeats every 32 cells.
 * @param point Where to sample it
 * @returns Noise in [0, 1]
 * @internal
 */
export const latticeNoise = (point: Vector3Node): FloatNode => {
  const offset = point.fract();
  const eased = offset.mul(offset).mul(offset.mul(-2).add(3));

  return texture3D(
    getLatticeVolume(),
    point.floor().add(eased).add(0.5).div(LATTICE_CELLS),
  ).level(float(0)).x as unknown as FloatNode;
};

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
  latticeNoise(point)
    .mul(0.65)
    .add(latticeNoise(point.mul(2.37).add(vec3(5.2, 1.3, 7.7))).mul(0.35))
    .sub(0.5)
    .mul(2.4);
