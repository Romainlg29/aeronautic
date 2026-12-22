import type { SunAndSkyIlluminance } from "@earthkit/globe/atmosphere";
import type { Vector3Tuple } from "three";
import { LUMINANCE_SCALE, meteredEv100, PARAMETERS } from "./atmosphere-units";

/**
 * The light at the aircraft, as the atmosphere works it out for the frame.
 * Linear RGB in the atmosphere's units.
 */
export type AtmosphereLighting = {
  /** Towards the sun, in world space */
  sunDirection: Vector3Tuple;

  /** The sun's illuminance on a surface facing it, through the air above */
  sun: Vector3Tuple;

  /** The sky's mean radiance all round: the dome, and the sunlit ground */
  sky: Vector3Tuple;

  /** What an incident light meter there reads, in EV at ISO 100 */
  ev100: number;
};

/** The ground's albedo as earthkit's model has it, lighting it from below. */
const GROUND_ALBEDO = PARAMETERS.groundAlbedo.x;

/**
 * Meters the light at a point as an incident meter with its dome up does: from
 * θ off its axis it shows (1 + cos θ) / 2 of its face.
 * @param sinElevation The sine of the sun's height above the horizon
 * @returns The sky's mean radiance, and the exposure the meter gives
 */
export const meterLight = (
  { sun, sky }: Pick<SunAndSkyIlluminance, "sun" | "sky">,
  sinElevation: number,
) => {
  const channel = (axis: "x" | "y" | "z") => {
    const dome = sky[axis];
    const ground =
      GROUND_ALBEDO * (sun[axis] * Math.max(sinElevation, 0) + dome);

    return {
      // Each a Lambertian radiance, E / π, over half the sphere
      radiance: (dome + ground) / (2 * Math.PI),
      metered: (sun[axis] * (1 + sinElevation)) / 2 + 1.5 * dome + 0.5 * ground,
    };
  };
  const red = channel("x");
  const green = channel("y");
  const blue = channel("z");
  const illuminance =
    0.2126 * red.metered + 0.7152 * green.metered + 0.0722 * blue.metered;

  return {
    sky: [red.radiance, green.radiance, blue.radiance] as Vector3Tuple,
    ev100: meteredEv100(illuminance / LUMINANCE_SCALE),
  };
};
