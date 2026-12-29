import { Vector3 } from "three";
import type { AfterburnerProfile, AfterburnerParams } from "../types";
import type { PlumeLight } from "./PlumeLight";
import { darkGlow } from "./plumeGlow";

/**
 * One nozzle's light, and what it was worked out for: adding a plume up is
 * dear, and is done again only once that has moved enough to see.
 * @internal
 */
export class NozzleLight {
  /** What its plume throws, before the exposure */
  readonly glow = darkGlow();

  /** Its luminance */
  luminance = 0;

  /** Where the middle of its light is this frame, world space */
  readonly center = new Vector3();

  /** Which of the lights has it this frame */
  holder: PlumeLight | null = null;

  params: AfterburnerParams | null = null;
  profile: AfterburnerProfile | null = null;
  throttle = Number.NaN;
  scale = Number.NaN;
  altitudeMeters = Number.NaN;
  airspeedMetersPerSecond = Number.NaN;
  temperatureOffsetKelvin = Number.NaN;
}
