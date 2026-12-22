// A colour from its chromaticity
// See docs/design/core.md

/** A chromaticity, CIE 1931 x and y */
export type Chromaticity = readonly [number, number];

/**
 * A blackbody's chromaticity, from Kim et al.'s cubic fits to the Planckian
 * locus (US patent 7,024,034, 2006), good from 1667 K to 25000 K.
 * @param temperatureKelvin The colour temperature, kelvin
 * @returns Its chromaticity
 * @example
 * ```tsx
 * import { chromaticityRgb, planckian } from "@aeronautic/core";
 *
 * const [red, green, blue] = chromaticityRgb(planckian(3200));
 *
 * console.log(red, green, blue);
 * ```
 */
export const planckian = (temperatureKelvin: number): Chromaticity => {
  const temperature = Math.min(Math.max(temperatureKelvin, 1667), 25000);
  const t1 = 1e3 / temperature;
  const t2 = t1 * t1;
  const t3 = t2 * t1;

  const x =
    temperature <= 4000
      ? -0.2661239 * t3 - 0.234358 * t2 + 0.8776956 * t1 + 0.17991
      : -3.0258469 * t3 + 2.1070379 * t2 + 0.2226347 * t1 + 0.24039;

  const y =
    temperature <= 2222
      ? -1.1063814 * x ** 3 - 1.3481102 * x ** 2 + 2.18555832 * x - 0.20219683
      : temperature <= 4000
        ? -0.9549476 * x ** 3 -
          1.37418593 * x ** 2 +
          2.09137015 * x -
          0.16748867
        : 3.081758 * x ** 3 - 5.8733867 * x ** 2 + 3.75112997 * x - 0.37001483;

  return [x, y];
};

/**
 * The linear sRGB colour of a chromaticity at a luminance of one.
 *
 * A spectral line is outside sRGB's gamut, and comes out with a negative
 * channel. It is desaturated towards white at the same luminance, just far
 * enough to bring it in: the nearest a display can show of it, as bright.
 * @param chromaticity x, y
 * @returns Linear sRGB whose luminance, 0.2126 R + 0.7152 G + 0.0722 B, is 1
 * @example
 * ```tsx
 * import { chromaticityRgb } from "@aeronautic/core";
 *
 * const [red, green, blue] = chromaticityRgb([0.69, 0.31]);
 *
 * console.log(red, green, blue);
 * ```
 */
export const chromaticityRgb = ([x, y]: Chromaticity): readonly [
  number,
  number,
  number,
] => {
  const safeY = Math.max(y, 1e-6);
  const cx = x / safeY;
  const cz = (1 - x - y) / safeY;

  // XYZ to linear sRGB, IEC 61966-2-1's D65 matrix
  const red = 3.2404542 * cx - 1.5371385 - 0.4985314 * cz;
  const green = -0.969266 * cx + 1.8760108 + 0.041556 * cz;
  const second = 0.0556434 * cx - 0.2040259 + 1.0572252 * cz;

  // White of luminance one is (1, 1, 1): mixed in, and the sum renormalised
  // to keep the luminance
  const white = Math.max(-Math.min(red, green, second), 0);

  return [
    (red + white) / (1 + white),
    (green + white) / (1 + white),
    (second + white) / (1 + white),
  ];
};
