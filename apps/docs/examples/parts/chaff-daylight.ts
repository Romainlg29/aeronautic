import type { CountermeasuresSettings } from "@aeronautic/countermeasures";
import { useMemo } from "react";
import type { Vector3Tuple } from "three";
import {
  CLEAR_SKY_CANDELAS_PER_SQUARE_METER,
  DAY_LUMINANCE_EXPOSURE,
} from "../shared/skies";

/** The light the fighter flies in. */
export type Daylight = {
  /** As settings, in the scene's light units */
  light: Pick<
    CountermeasuresSettings,
    | "exposure"
    | "sunDirection"
    | "sunColor"
    | "sunIntensity"
    | "skyColor"
    | "skyIntensity"
  >;

  /** The sun's illuminance there, lux */
  lux: number;
};

/** What the sun gives a surface square to it, above the atmosphere. */
const SUN_LUX_OUT = 128_000;

/** What the ground gives back of what falls on it: a field's. */
const GROUND_ALBEDO = 0.2;

/** Kasten and Young, 1989. */
const airMass = (elevationRadians: number) =>
  1 /
  (Math.sin(elevationRadians) +
    0.50572 * ((elevationRadians * 180) / Math.PI + 6.07995) ** -1.6364);

/** Through the air, Meinel and Meinel's fit, 1976: about 90,000 lux overhead. */
const sunLux = (elevationRadians: number) =>
  SUN_LUX_OUT * 0.7 ** (airMass(elevationRadians) ** 0.678);

/**
 * Daylight under a clear sky, for a sun at an elevation and a bearing from the
 * nose round to the left, exposed as the stage's day is.
 */
export const useClearDaylight = (elevation: number, bearing: number) =>
  useMemo(() => {
    const exposure = DAY_LUMINANCE_EXPOSURE;
    const lux = sunLux(elevation);
    const sunDirection: Vector3Tuple = [
      -Math.sin(bearing) * Math.cos(elevation),
      Math.sin(elevation),
      -Math.cos(bearing) * Math.cos(elevation),
    ];

    // The ground, lit by the sun and the sky, is the lower half of every way
    const skyLux = Math.PI * CLEAR_SKY_CANDELAS_PER_SQUARE_METER;
    const groundCandelasPerSquareMeter =
      (GROUND_ALBEDO * (lux * Math.sin(elevation) + skyLux)) / Math.PI;
    const around =
      (CLEAR_SKY_CANDELAS_PER_SQUARE_METER + groundCandelasPerSquareMeter) / 2;
    const light = {
      exposure,
      sunDirection,
      sunColor: [1, 0.96, 0.9] as const,
      sunIntensity: lux * exposure,
      skyColor: [0.55, 0.68, 0.9] as const,
      skyIntensity: around * exposure,
    };

    return { light, lux, skyIntensity: skyLux * exposure };
  }, [elevation, bearing]);
