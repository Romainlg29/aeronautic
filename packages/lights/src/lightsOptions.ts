import type { Flight, SceneBackdrop } from "@aeronautic/core";
import {
  defaultLightsAir,
  defaultLightsLook,
  type AntiCollisionLightOptions,
  type LandingLightOptions,
  type LightsAir,
  type LightsLook,
  type LightsQuality,
  type LightsQualityName,
  type NavigationLightOptions,
} from "./types";

/**
 * Where the aircraft's frame sits on the group, and which way it faces.
 */
export type LightsFrame = {
  /** Its origin, in the group's frame */
  position?: readonly [number, number, number];

  /** Which way the aircraft flies, in the group's frame. By default -Z */
  forward?: readonly [number, number, number];

  /** Which way is up for it. By default +Y */
  up?: readonly [number, number, number];
};

/**
 * What can change as the aircraft flies: the air, the eye and the gear. Each
 * one left out is at its default.
 */
export type LightsSettings = Partial<LightsAir & LightsLook> & {
  /**
   * The landing gear, 0 up to 1 down: a lamp on it lights only when down. Down
   * by default
   */
  gear?: number;

  /** How fast its clock runs. 1 by default, real time */
  timeScale?: number;
};

/**
 * How one aircraft's lights are set up: the settings, the lights, and what
 * they hang on.
 */
export type LightsOptions = LightsSettings & {
  navigationLights?: readonly NavigationLightOptions[];
  antiCollisionLights?: readonly AntiCollisionLightOptions[];
  landingLights?: readonly LandingLightOptions[];

  frame?: LightsFrame;

  /** How finely the beams are drawn: a preset's name, or the fields */
  quality?: LightsQualityName | Partial<LightsQuality>;

  /**
   * The opaque scene drawn in a pass of its own, as core's `createVolumePass`
   * sets up: put `volumes` in `pass.scene` and give `pass.backdrop` here.
   * The glare is then drawn in `volumes` too, over an atmosphere's sky, its
   * depth hiding the lights behind the airframe
   */
  backdrop?: SceneBackdrop;

  /**
   * The flight to read the altitude, the air's density and the gear from, every
   * frame. What it gives wins over the settings
   */
  flight?: Flight | null;
};

/**
 * What the lights come to now.
 */
export type LightsState = {
  /** How many are lit: switched on, and a lamp on the gear with it down */
  lit: number;

  /** Whether the landing gear is down */
  isGearDown: boolean;
};

/**
 * Every setting at its default.
 * @returns A new object
 * @example
 * ```tsx
 * import { defaultLightsSettings } from "@aeronautic/lights";
 *
 * console.log(defaultLightsSettings().visibilityMeters); // 23000
 * ```
 */
export const defaultLightsSettings = (): Required<LightsSettings> => ({
  ...defaultLightsAir(),
  ...defaultLightsLook(),
  gear: 1,
  timeScale: 1,
});
