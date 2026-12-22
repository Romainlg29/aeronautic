import type { Flight, SceneBackdrop } from "@aeronautic/core";
import type {
  AntiCollisionDials,
  AntiCollisionLight,
  BeamLight,
  LightsAir,
  LightsIlluminate,
  LightsLook,
  LightsQuality,
  LightsQualityName,
  LightsSwitches,
  NavigationDials,
  NavigationLight,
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
 * Where the lights are on the airframe.
 */
export type LightsAirframe = {
  navigation: readonly NavigationLight[];
  anticollision: readonly AntiCollisionLight[];
  beams: readonly BeamLight[];
};

/**
 * How one aircraft's lights are set up. Every group over its defaults.
 */
export type LightsOptions = {
  /** Where the lights are */
  airframe?: Partial<LightsAirframe>;

  /** Which are on */
  switches?: Partial<LightsSwitches>;

  navigation?: Partial<NavigationDials>;
  anticollision?: Partial<AntiCollisionDials>;
  air?: Partial<LightsAir>;
  look?: Partial<LightsLook>;
  illuminate?: Partial<LightsIlluminate>;

  /** The landing gear, 0 up to 1 down: a lamp on it lights only when down */
  gear?: number;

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
   * A shared flight to read the altitude, the air's density and the gear
   * from, every frame. What it gives wins over `air` and `gear`
   */
  source?: Flight | null;
};
