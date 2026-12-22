// A flame as the eye and a seeker see it
// See docs/design/countermeasures.md

/** Planck's constant, J s */
const PLANCK_H = 6.62607015e-34;

/** The speed of light, m/s */
const LIGHT_C = 2.99792458e8;

/** Boltzmann's constant, J/K */
const BOLTZMANN_K = 1.380649e-23;

/**
 * The most luminous efficacy, lm/W, at 555 nm: the candela's definition
 */
export const KM = 683;

/**
 * The CIE 1924 photopic luminosity function V(λ), every 10 nm from 380 to
 * 780 nm, as CIE 018:2019 tabulates it.
 */
export const PHOTOPIC: readonly number[] = [
  0.000039, 0.00012, 0.000396, 0.00121, 0.004, 0.0116, 0.023, 0.038, 0.06,
  0.09098, 0.13902, 0.20802, 0.323, 0.503, 0.71, 0.862, 0.954, 0.99495, 0.995,
  0.952, 0.87, 0.757, 0.631, 0.503, 0.381, 0.265, 0.175, 0.107, 0.061, 0.032,
  0.017, 0.00821, 0.004102, 0.002091, 0.001047, 0.00052, 0.000249, 0.00012,
  0.00006, 0.00003, 0.000015,
];

/** The first wavelength of `PHOTOPIC`, metres */
const PHOTOPIC_START_METERS = 380e-9;

/** Its step, metres */
const PHOTOPIC_STEP_METERS = 10e-9;

/**
 * A blackbody's spectral radiance, Planck's law.
 * @param wavelengthMeters The wavelength, metres
 * @param temperatureKelvin Its temperature, kelvin
 * @returns W/(m² sr m)
 * @example
 * ```tsx
 * import { planck } from "@aeronautic/countermeasures/physics";
 *
 * const result = planck(550e-9, 2200);
 *
 * console.log(result);
 * ```
 */
export const planck = (
  wavelengthMeters: number,
  temperatureKelvin: number,
): number =>
  (2 * PLANCK_H * LIGHT_C ** 2) /
  wavelengthMeters ** 5 /
  Math.expm1(
    (PLANCK_H * LIGHT_C) / (wavelengthMeters * BOLTZMANN_K * temperatureKelvin),
  );

/**
 * A blackbody's radiance over a band of wavelengths.
 * @param lowMeters The band's short end, metres
 * @param highMeters Its long end, metres
 * @param temperatureKelvin The temperature, kelvin
 * @returns W/(m² sr)
 * @example
 * ```tsx
 * import { bandRadiance } from "@aeronautic/countermeasures/physics";
 *
 * const result = bandRadiance(3e-6, 5e-6, 2200);
 *
 * console.log(result);
 * ```
 */
export const bandRadiance = (
  lowMeters: number,
  highMeters: number,
  temperatureKelvin: number,
): number => {
  // Planck's law is smooth over a band this narrow: the midpoint rule
  const steps = 256;
  const step = (highMeters - lowMeters) / steps;
  let sum = 0;

  for (let index = 0; index < steps; index++) {
    sum += planck(lowMeters + (index + 0.5) * step, temperatureKelvin);
  }

  return sum * step;
};

/**
 * A blackbody's luminance: its spectrum through the photopic curve.
 * @param temperatureKelvin The temperature, kelvin
 * @returns cd/m²
 * @example
 * ```tsx
 * import { blackbodyLuminance } from "@aeronautic/countermeasures/physics";
 *
 * const candelasPerSquareMeter = blackbodyLuminance(2200);
 *
 * console.log(candelasPerSquareMeter);
 * ```
 */
export const blackbodyLuminance = (temperatureKelvin: number): number => {
  // The trapezoid rule over the CIE's own 10 nm table, whose ends are nil
  let sum = 0;

  for (let index = 0; index < PHOTOPIC.length; index++) {
    const weight = index === 0 || index === PHOTOPIC.length - 1 ? 0.5 : 1;
    const wavelength = PHOTOPIC_START_METERS + index * PHOTOPIC_STEP_METERS;

    sum += weight * PHOTOPIC[index] * planck(wavelength, temperatureKelvin);
  }

  return KM * sum * PHOTOPIC_STEP_METERS;
};
