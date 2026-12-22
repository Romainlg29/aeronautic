import {
  AEROSOL_ALBEDO,
  AEROSOL_ASYMMETRY,
  type Extinction,
} from "@aeronautic/core";

// The landing and taxi lights' beams
// See docs/design/lights.md

/**
 * A lamp, as its catalogue gives it.
 */
export type Lamp = {
  /** On its axis, candela */
  peakCandelas: number;

  /** The beam's full width to a tenth of the peak, across and up, degrees */
  spreadDegrees: readonly [number, number];

  /** Its colour temperature, kelvin */
  temperatureKelvin: number;
};

/**
 * Lamps, by name.
 */
export const LAMP = {
  /**
   * A 600 W PAR-64 sealed-beam landing lamp: 600 000 cd, 11° across and 12°
   * up. Its tungsten filament is taken at CIE illuminant A's 2856 K
   */
  landing: {
    peakCandelas: 600_000,
    spreadDegrees: [11, 12],
    temperatureKelvin: 2856,
  },

  /**
   * A 250 W PAR-46 taxi floodlight: 75 000 cd over a wide, flat beam, 50°
   * across and 10° up, its filament taken at 2856 K too
   */
  taxi: {
    peakCandelas: 75_000,
    spreadDegrees: [50, 10],
    temperatureKelvin: 2856,
  },
} as const satisfies Record<string, Lamp>;

/** A lamp's name */
export type LampName = keyof typeof LAMP;

/** ln 10: the Gaussian's exponent at the spread's edge, a tenth */
const LN10 = Math.log(10);

/**
 * A lamp's intensity towards a direction in its own frame: z along its axis,
 * x across, y up.
 * @param lamp The lamp
 * @param x Across
 * @param y Up
 * @param z Along the axis
 * @returns Candela
 * @example
 * ```tsx
 * import { LAMP } from "@aeronautic/lights";
 * import { beamIntensity } from "@aeronautic/lights/physics";
 *
 * const result = beamIntensity(LAMP.landing, 0, 0, 1);
 *
 * console.log(result);
 * ```
 */
export const beamIntensity = (
  lamp: Lamp,
  x: number,
  y: number,
  z: number,
): number => {
  if (z <= 0) return 0;

  const across = Math.atan2(x, z) / ((lamp.spreadDegrees[0] * Math.PI) / 360);
  const up = Math.atan2(y, z) / ((lamp.spreadDegrees[1] * Math.PI) / 360);

  return lamp.peakCandelas * Math.exp(-LN10 * (across * across + up * up));
};

/**
 * The half-angles, across and up, at which a beam falls to a share of its
 * peak.
 * @param lamp The lamp
 * @param share 0 to 1
 * @returns Radians, across and up
 * @example
 * ```tsx
 * import { LAMP } from "@aeronautic/lights";
 * import { beamHalfAngles } from "@aeronautic/lights/physics";
 *
 * const result = beamHalfAngles(LAMP.landing, 0.5);
 *
 * console.log(result);
 * ```
 */
export const beamHalfAngles = (lamp: Lamp, share: number): [number, number] => {
  const reach = Math.sqrt(Math.log10(1 / Math.min(Math.max(share, 1e-12), 1)));

  return [
    Math.min((lamp.spreadDegrees[0] * Math.PI * reach) / 360, 1.5),
    Math.min((lamp.spreadDegrees[1] * Math.PI * reach) / 360, 1.5),
  ];
};

/**
 * Rayleigh's phase function.
 * @param cosTheta The scattering angle's cosine
 * @returns Per steradian
 * @example
 * ```tsx
 * import { rayleighPhase } from "@aeronautic/lights/physics";
 *
 * const result = rayleighPhase(0.5);
 *
 * console.log(result);
 * ```
 */
export const rayleighPhase = (cosTheta: number): number =>
  (3 / (16 * Math.PI)) * (1 + cosTheta * cosTheta);

/**
 * Henyey and Greenstein's phase function.
 * @param cosTheta The scattering angle's cosine
 * @param asymmetry The asymmetry, -1 to 1
 * @returns Per steradian
 * @example
 * ```tsx
 * import { henyeyGreenstein } from "@aeronautic/lights/physics";
 *
 * const result = henyeyGreenstein(0.5, 0.7);
 *
 * console.log(result);
 * ```
 */
export const henyeyGreenstein = (cosTheta: number, asymmetry: number): number =>
  (1 - asymmetry * asymmetry) /
  (4 * Math.PI * (1 + asymmetry * asymmetry - 2 * asymmetry * cosTheta) ** 1.5);

/**
 * How far along a beam its light in the air is worth drawing. Looking back
 * along it, the light scattered from beyond a range r is at most
 * ∫ I β p(0) / s² ds = I β p(0) / r: past where that falls below the
 * faintest luminance worth drawing, nothing shows.
 * @param lamp The lamp
 * @param air The air's extinction
 * @param floorCandelasPerSquareMeter The faintest luminance worth drawing, cd/m²
 * @returns Metres
 * @example
 * ```tsx
 * import { LAMP } from "@aeronautic/lights";
 * import { beamRange } from "@aeronautic/lights/physics";
 * import type { Extinction } from "@aeronautic/core";
 *
 * declare const air: Extinction;
 *
 * const result = beamRange(LAMP.landing, air, 0.01);
 *
 * console.log(result);
 * ```
 */
export const beamRange = (
  lamp: Lamp,
  air: Extinction,
  floorCandelasPerSquareMeter: number,
): number => {
  let most = 0;

  for (let channel = 0; channel < 3; channel++) {
    most = Math.max(
      most,
      air.rayleigh[channel] * rayleighPhase(1) +
        air.aerosol[channel] *
          AEROSOL_ALBEDO *
          henyeyGreenstein(1, AEROSOL_ASYMMETRY),
    );
  }

  return (
    (lamp.peakCandelas * most) / Math.max(floorCandelasPerSquareMeter, 1e-12)
  );
};
