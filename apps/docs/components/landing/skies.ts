import type { Vector3Tuple } from "three";
import { NIGHT, type SkyPalette } from "@/examples/shared/skies";

/** Where the sun is, for the skin and the vapor both. */
export const SUN: Vector3Tuple = [5, 10, 5];

/** Darker than the examples' night, so the plumes and the lights carry it. */
export const LANDING_NIGHT: SkyPalette = {
  ...NIGHT,
  hemisphereIntensity: 0.25,
  sunIntensity: 0.5,
  sunColor: "#b8c8ff",
  reflections: 0.12,
};
