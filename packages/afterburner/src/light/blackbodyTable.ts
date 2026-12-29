import { DataUtils } from "three";
import {
  BLACKBODY_MAX_KELVIN,
  BLACKBODY_MIN_KELVIN,
  BLACKBODY_TEXELS,
  getBlackbodyLut,
} from "../blackbody";
import { clamp } from "../plumeProfile";

let table: Float32Array | null = null;

/** The shader's lookup, out of its half floats: one curve for both. */
const readTable = (): Float32Array => {
  const halves = getBlackbodyLut().image.data as Uint16Array;

  return Float32Array.from(halves, (half) => DataUtils.fromHalfFloat(half));
};

/**
 * What a blackbody glows, read as the shader reads it: a fetch, where
 * `blackbodyRgb` integrates the spectrum.
 * @param temperatureKelvin The temperature
 * @param target Where to write the linear sRGB, a luminance of one at 2000 K
 * @hot
 * @internal
 */
export const readBlackbody = (
  temperatureKelvin: number,
  target: Float64Array,
) => {
  table ??= readTable();

  const share = clamp(
    (temperatureKelvin - BLACKBODY_MIN_KELVIN) /
      (BLACKBODY_MAX_KELVIN - BLACKBODY_MIN_KELVIN),
    0,
    1,
  );
  const along = share * (BLACKBODY_TEXELS - 1);
  const texel = Math.min(Math.floor(along), BLACKBODY_TEXELS - 2);
  const blend = along - texel;
  const from = texel * 4;
  const to = from + 4;
  const luminance =
    2 ** (table[from + 3] + (table[to + 3] - table[from + 3]) * blend);

  for (let primary = 0; primary < 3; primary++) {
    const low = table[from + primary];

    target[primary] = (low + (table[to + primary] - low) * blend) * luminance;
  }
};
