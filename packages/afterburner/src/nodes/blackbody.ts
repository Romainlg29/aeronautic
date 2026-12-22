import type { Vector3Node, FloatNode } from "@aeronautic/core";
import { clamp, exp2, float, texture, vec2 } from "three/tsl";
import type { Texture } from "three";
import {
  BLACKBODY_MAX_KELVIN,
  BLACKBODY_MIN_KELVIN,
  BLACKBODY_TEXELS,
  getBlackbodyLut,
} from "../blackbody";

/**
 * What a blackbody glows at one temperature, in linear sRGB, as TSL.
 *
 * A luminance of one at 2000 K. Sampled with an explicit level, so it is safe
 * anywhere, a march loop's non-uniform control flow included.
 * @param temperatureKelvin The temperature, in kelvin
 * @param lut The lookup, `getBlackbodyLut()` by default
 * @returns The radiance
 * @example
 * ```tsx
 * import { blackbody } from "@aeronautic/afterburner/nodes";
 * import { MeshBasicNodeMaterial } from "three/webgpu";
 * import { float } from "three/tsl";
 *
 * const material = new MeshBasicNodeMaterial();
 *
 * material.colorNode = blackbody(float(1800));
 * ```
 */
export const blackbody = (
  temperatureKelvin: FloatNode,
  lut: Texture = getBlackbodyLut(),
): Vector3Node => {
  // Onto texel centres, so the ends of the range are the ends of the table
  const along = clamp(
    temperatureKelvin
      .sub(BLACKBODY_MIN_KELVIN)
      .div(BLACKBODY_MAX_KELVIN - BLACKBODY_MIN_KELVIN),
    0,
    1,
  );

  const coordinate = along
    .mul(BLACKBODY_TEXELS - 1)
    .add(0.5)
    .div(BLACKBODY_TEXELS);

  const sample = texture(lut, vec2(coordinate, 0.5)).level(float(0));

  return sample.rgb.mul(exp2(sample.a)) as unknown as Vector3Node;
};
