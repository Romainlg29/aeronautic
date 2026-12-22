import { Color, type ColorRepresentation, type Vector3Tuple } from "three";

/** The sun's and the sky's light on what a volume scatters. */
export type SkyLook = {
  sunColor: Vector3Tuple;
  sunIntensity: number;
  skyColor: Vector3Tuple;
  skyIntensity: number;
};

/** One sky: its colour, its lamps, and its light on the effects. */
export type SkyPalette = {
  background: ColorRepresentation;
  grid: ColorRepresentation;
  hemisphereIntensity: number;
  sunIntensity: number;
  sunColor: ColorRepresentation;

  /** How strongly metal reflects the room round it */
  reflections: number;
  look: SkyLook;
};

export const NIGHT: SkyPalette = {
  background: "#05070b",
  grid: "#121620",
  hemisphereIntensity: 0.6,
  sunIntensity: 1.2,
  sunColor: "#ffffff",
  reflections: 0.35,
  look: {
    sunColor: [0.7, 0.78, 1],
    sunIntensity: 0.6,
    skyColor: [0.08, 0.1, 0.18],
    skyIntensity: 0.15,
  },
};

export const DAY: SkyPalette = {
  background: "#6f9fd8",
  grid: "#4f74a3",
  hemisphereIntensity: 1.6,
  sunIntensity: 3,
  sunColor: "#ffffff",
  reflections: 0.35,
  look: {
    sunColor: [1, 0.96, 0.9],
    sunIntensity: 3,
    skyColor: [0.55, 0.68, 0.9],
    skyIntensity: 1,
  },
};

/**
 * A plume's radiance is in units of a blackbody's at 2000 K, about 4.8e5 cd/m².
 * The old candela's platinum, at 2042 K, was 6e5.
 */
export const BLACKBODY_CANDELAS_PER_SQUARE_METER = 4.8e5;

/** A clear sky, away from the sun. */
export const CLEAR_SKY_CANDELAS_PER_SQUARE_METER = 6000;

const daySky = new Color(DAY.background);
const daySkyLuminance =
  0.2126 * daySky.r + 0.7152 * daySky.g + 0.0722 * daySky.b;

/**
 * The exposure of what is in cd/m², the lights and the flares, by day: the
 * clear sky sets the camera, and is drawn at the background's luminance.
 */
export const DAY_LUMINANCE_EXPOSURE =
  daySkyLuminance / CLEAR_SKY_CANDELAS_PER_SQUARE_METER;

/** The same camera's exposure in a plume's own unit. */
export const DAY_PLUME_EXPOSURE =
  BLACKBODY_CANDELAS_PER_SQUARE_METER * DAY_LUMINANCE_EXPOSURE;
