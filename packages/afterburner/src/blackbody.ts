import {
  ClampToEdgeWrapping,
  DataTexture,
  DataUtils,
  HalfFloatType,
  LinearFilter,
  RGBAFormat,
} from "three";

// What colour, and how bright, a thing at one temperature glows
// See docs/design/afterburner.md

/**
 * The temperature whose blackbody has a luminance of exactly one
 */
export const REFERENCE_TEMPERATURE_KELVIN = 2000;

/**
 * The coolest temperature the lookup covers.
 */
export const BLACKBODY_MIN_KELVIN = 500;

/** The hottest temperature the lookup covers. */
export const BLACKBODY_MAX_KELVIN = 6000;

/**
 * How many texels the lookup has
 * @internal
 */
export const BLACKBODY_TEXELS = 256;

// The CIE 1931 2° observer as a sum of piecewise Gaussians (Wyman, Sloan and
// Shirley 2013), which is within a percent or two of the tabulated curves
const lobe = (nm: number, mean: number, below: number, above: number) => {
  const deviation = (nm - mean) / (nm < mean ? below : above);

  return Math.exp(-0.5 * deviation * deviation);
};

const cieX = (nm: number) =>
  1.056 * lobe(nm, 599.8, 37.9, 31.0) +
  0.362 * lobe(nm, 442.0, 16.0, 26.7) -
  0.065 * lobe(nm, 501.1, 20.4, 26.2);

const cieY = (nm: number) =>
  0.821 * lobe(nm, 568.8, 46.9, 40.5) + 0.286 * lobe(nm, 530.9, 16.3, 31.1);

const cieZ = (nm: number) =>
  1.217 * lobe(nm, 437.0, 11.8, 36.0) + 0.681 * lobe(nm, 459.0, 26.0, 13.8);

/**
 * Spectral radiance of a blackbody, in arbitrary but consistent units.
 * @param nm Wavelength, in nanometres
 * @param temperatureKelvin Temperature, in kelvin
 * @returns The radiance
 */
const planck = (nm: number, temperatureKelvin: number): number => {
  const metres = nm * 1e-9;

  return (
    3.7418e-16 /
    metres ** 5 /
    Math.expm1(0.014388 / (metres * temperatureKelvin))
  );
};

/**
 * A blackbody in linear sRGB, unnormalised.
 * @param temperatureKelvin Temperature, in kelvin
 * @returns [r, g, b, luminance]
 */
const blackbodyRaw = (
  temperatureKelvin: number,
): [number, number, number, number] => {
  let x = 0;
  let y = 0;
  let z = 0;

  for (let nm = 380; nm <= 780; nm += 2) {
    const radiance = planck(nm, temperatureKelvin);

    x += radiance * cieX(nm);
    y += radiance * cieY(nm);
    z += radiance * cieZ(nm);
  }

  // XYZ to linear sRGB, D65. Out of gamut is clipped rather than carried: a
  // deep red glow has a slightly negative blue, which no display can show
  return [
    Math.max(0, 3.2406 * x - 1.5372 * y - 0.4986 * z),
    Math.max(0, -0.9689 * x + 1.8758 * y + 0.0415 * z),
    Math.max(0, 0.0557 * x - 0.204 * y + 1.057 * z),
    y,
  ];
};

const REFERENCE_LUMINANCE = blackbodyRaw(REFERENCE_TEMPERATURE_KELVIN)[3];

/**
 * What a blackbody at one temperature glows, in linear sRGB.
 * @param temperatureKelvin Temperature, in kelvin
 * @returns [r, g, b], a luminance of one at the reference temperature
 * @example
 * ```tsx
 * import { blackbodyRgb } from "@aeronautic/afterburner/physics";
 *
 * const [r, g, b] = blackbodyRgb(1800);
 *
 * console.log(r, g, b);
 * ```
 */
export const blackbodyRgb = (
  temperatureKelvin: number,
): [number, number, number] => {
  const [red, green, blue] = blackbodyRaw(temperatureKelvin);

  return [
    red / REFERENCE_LUMINANCE,
    green / REFERENCE_LUMINANCE,
    blue / REFERENCE_LUMINANCE,
  ];
};

/**
 * The luminance of a blackbody, relative to the reference temperature.
 * @param temperatureKelvin Temperature, in kelvin
 * @returns The luminance, one at the reference temperature
 * @example
 * ```tsx
 * import { blackbodyLuminance } from "@aeronautic/afterburner/physics";
 *
 * const candelasPerSquareMeter = blackbodyLuminance(2000);
 *
 * console.log(candelasPerSquareMeter);
 * ```
 */
export const blackbodyLuminance = (temperatureKelvin: number): number =>
  blackbodyRaw(temperatureKelvin)[3] / REFERENCE_LUMINANCE;

let lut: DataTexture | null = null;

/**
 * The blackbody lookup the shader samples, built once and shared.
 *
 * rgb is the colour divided by its luminance, which is gentle, and alpha is
 * the luminance's base-two log, which is a nearly straight line in 1/T. So a
 * linear filter between texels interpolates both well, and a half float holds
 * all of it: the luminance runs over twenty orders of magnitude here.
 * @returns The texture
 * @example
 * ```tsx
 * import { getBlackbodyLut } from "@aeronautic/afterburner/physics";
 *
 * const blackbodyLut = getBlackbodyLut();
 *
 * console.log(blackbodyLut);
 * ```
 */
export const getBlackbodyLut = (): DataTexture => {
  if (lut !== null) {
    return lut;
  }

  const data = new Uint16Array(BLACKBODY_TEXELS * 4);

  for (let texel = 0; texel < BLACKBODY_TEXELS; texel++) {
    const temperatureKelvin =
      BLACKBODY_MIN_KELVIN +
      ((BLACKBODY_MAX_KELVIN - BLACKBODY_MIN_KELVIN) * texel) /
        (BLACKBODY_TEXELS - 1);

    const [red, green, blue, y] = blackbodyRaw(temperatureKelvin);
    const luminance = Math.max(y, 1e-30);

    data[texel * 4] = DataUtils.toHalfFloat(red / luminance);
    data[texel * 4 + 1] = DataUtils.toHalfFloat(green / luminance);
    data[texel * 4 + 2] = DataUtils.toHalfFloat(blue / luminance);
    data[texel * 4 + 3] = DataUtils.toHalfFloat(
      Math.log2(luminance / REFERENCE_LUMINANCE),
    );
  }

  lut = new DataTexture(data, BLACKBODY_TEXELS, 1, RGBAFormat, HalfFloatType);

  lut.name = "afterburner_blackbody";
  lut.magFilter = LinearFilter;
  lut.minFilter = LinearFilter;
  lut.wrapS = ClampToEdgeWrapping;
  lut.wrapT = ClampToEdgeWrapping;
  lut.generateMipmaps = false;
  lut.needsUpdate = true;

  return lut;
};
