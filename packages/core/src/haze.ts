import { standardAtmosphere } from "./atmosphere";

// The air between a light and the eye
// See docs/design/core.md

/** The Rayleigh scattering of sea-level air at 680, 550 and 440 nm, per metre */
export const RAYLEIGH_SEA_LEVEL: readonly [number, number, number] = [
  5.802e-6, 13.558e-6, 33.1e-6,
];

/** The three wavelengths, nanometres */
export const WAVELENGTHS_NANOMETERS: readonly [number, number, number] = [
  680, 550, 440,
];

/** Koschmieder's constant: -ln 0.02, the contrast threshold */
export const KOSCHMIEDER = 3.912;

/** Ångström's exponent for continental haze */
export const ANGSTROM_EXPONENT = 1.3;

/**
 * How much of the light the haze scatters rather than absorbs: continental
 * aerosol's single scattering albedo at 550 nm, about 0.9.
 */
export const AEROSOL_ALBEDO = 0.9;

/**
 * Henyey–Greenstein's asymmetry for haze: about 0.7, light scattered mostly
 * forward.
 */
export const AEROSOL_ASYMMETRY = 0.7;

/**
 * The air's density as a share of the standard sea level's.
 * @param altitudeMeters Metres above sea level
 * @returns ρ / ρ₀
 * @example
 * ```tsx
 * import { densityRatio } from "@aeronautic/core";
 *
 * densityRatio(11_000); // about 0.3
 * ```
 */
export const densityRatio = (altitudeMeters: number): number => {
  const air = standardAtmosphere(altitudeMeters);

  return (air.pressure * 288.15) / air.temperatureKelvin;
};

/**
 * The air's extinction, per metre at each wavelength.
 */
export type Extinction = {
  /** By the molecules, which absorb nothing */
  rayleigh: [number, number, number];

  /** By the haze, scattered and absorbed */
  aerosol: [number, number, number];
};

/**
 * The air's extinction from the day's visibility.
 * @param visibilityMeters The meteorological range, metres
 * @param density The air's density as a share of sea level's
 * @returns Per metre at 680, 550 and 440 nm
 * @example
 * ```tsx
 * import { extinction, transmission } from "@aeronautic/core";
 *
 * const hazy = extinction(8000);
 *
 * transmission(hazy, 2000);
 * ```
 */
export const extinction = (
  visibilityMeters: number,
  density = 1,
): Extinction => {
  const rayleigh = RAYLEIGH_SEA_LEVEL.map((beta) => beta * density) as [
    number,
    number,
    number,
  ];

  // What the visibility leaves the haze, at 550 nm, and at the others by
  // Ångström's law
  const total = KOSCHMIEDER / Math.max(visibilityMeters, 1);
  const haze = Math.max(total - rayleigh[1], 0);
  const aerosol = WAVELENGTHS_NANOMETERS.map(
    (wavelength) => haze * (wavelength / 550) ** -ANGSTROM_EXPONENT,
  ) as [number, number, number];

  return { rayleigh, aerosol };
};

/**
 * How much of a light gets through a length of the air, at each wavelength.
 * @param air Its extinction
 * @param distanceMeters How far
 * @param target Where to write it
 * @returns target: 0 to 1, red, green and blue
 * @example
 * ```tsx
 * import { transmission, extinction } from "@aeronautic/core";
 *
 * const [red, green, blue] = transmission(extinction(20_000), 5000);
 *
 * console.log(red, green, blue);
 * ```
 */
export const transmission = (
  air: Extinction,
  distanceMeters: number,
  target: [number, number, number] = [0, 0, 0],
): [number, number, number] => {
  for (let channel = 0; channel < 3; channel++) {
    target[channel] = Math.exp(
      -(air.rayleigh[channel] + air.aerosol[channel]) * distanceMeters,
    );
  }

  return target;
};
