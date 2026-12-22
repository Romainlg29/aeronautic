import type { Ref } from "react";
import type {
  LightsQuality,
  LightsQualityName,
  LightsIlluminate,
  LightsLook,
  LightsAir,
  AntiCollisionDials,
  NavigationDials,
  LightsSwitches,
} from "../types";
import { type EffectProps } from "@aeronautic/core/react";
import type { Lights as Core } from "../Lights";
import type { LightsAirframe } from "../lightsOptions";

/**
 * What a `<Lights>`'s ref holds: the lights themselves, to drive every frame.
 */
export type LightsHandle = Core;

/** Props for `<Lights>`: every `<group>` prop, and these. */
export type LightsProps = EffectProps & {
  /**
   * Where the lights are: positions in the group's frame, or the model's
   * nodes. Compared array by array, so keep them in a memo or a constant
   */
  airframe?: Partial<LightsAirframe>;

  /** Which are on */
  switches?: Partial<LightsSwitches>;

  /** The position lights' intensity, spill and colours */
  navigation?: Partial<NavigationDials>;

  /** The beacons' and strobes' intensity, rate, flash and colours */
  anticollision?: Partial<AntiCollisionDials>;

  /** The altitude and the day's visibility */
  air?: Partial<LightsAir>;

  /** The exposure, and the eye the glare is for */
  look?: Partial<LightsLook>;

  /** Which lights light the scene as well as being seen */
  illuminate?: Partial<LightsIlluminate>;

  /** The landing gear, 0 up to 1 down, for the lamps on it. Down by default */
  gear?: number;

  /**
   * How finely the beams are drawn: `"low"`, `"medium"`, `"high"` (the
   * default) or `"ultra"`, or `{ steps }`
   */
  quality?: LightsQualityName | Partial<LightsQuality>;

  /** The lights themselves, to drive every frame */
  ref?: Ref<LightsHandle>;
};
