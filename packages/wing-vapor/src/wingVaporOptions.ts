import type { Flight, SceneBackdrop } from "@aeronautic/core";
import type { Object3D } from "three";
import type { SolvedLift } from "./solved/liftSpread";
import type { MeasuredAirframe } from "./measure";
import {
  defaultVaporAir,
  defaultVaporAirframe,
  defaultVaporFlight,
  defaultVaporLook,
  type VaporAir,
  type VaporAirframe,
  type VaporEffects,
  type VaporFlight,
  type VaporLook,
  type VaporQuality,
  type VaporQualityName,
} from "./types";

/**
 * Where the airframe's frame sits on the object it follows.
 */
export type WingVaporFrame = {
  /**
   * Its origin, in the object's frame: where the airframe's stations are
   * measured from
   */
  position?: readonly [number, number, number];

  /** Which way the aircraft flies, in the object's frame. By default -Z */
  forward?: readonly [number, number, number];

  /** Which way is up for it. By default +Y */
  up?: readonly [number, number, number];
};

/**
 * What can change as the aircraft flies: its numbers, its speed, its day, the
 * light on the vapour. Each one left out is at its default, or as measured.
 *
 * The sideslip and the roll rate have the flight's signs: the air from the
 * right, and the right wing going down, are positive.
 */
export type WingVaporSettings = Partial<
  VaporAirframe & VaporFlight & VaporAir & VaporLook
> & {
  /** How fast the moisture's clock runs. 1 by default, real time */
  timeScale?: number;
};

/**
 * How one aircraft's vapour is set up: its settings, which phenomena it draws,
 * every one by default, and what it hangs on.
 */
export type WingVaporOptions = WingVaporSettings &
  Partial<VaporEffects> & {
    /** What it follows: the aircraft's model, or any node of it */
    object?: Object3D | null;

    frame?: WingVaporFrame;

    /** The aircraft as measured, by `captureAirframe` or read from JSON */
    capture?: MeasuredAirframe | null;

    /** What it lifts, captured ahead of time, in place of the fitted wing's */
    lift?: SolvedLift | null;

    /** What a frame may spend: a preset's name, or the fields. `high` by default */
    quality?: VaporQualityName | Partial<VaporQuality>;

    /**
     * The opaque scene drawn in a pass of its own, as core's `createVolumePass`
     * sets up: put `mesh` in `pass.scene` and give `pass.backdrop` here
     */
    backdrop?: SceneBackdrop;

    /**
     * The flight to read the airspeed, the angles and the day from, every
     * frame. What it gives wins over the settings
     */
    flight?: Flight | null;
  };

/**
 * Every setting at its default.
 * @returns A new object
 * @example
 * ```tsx
 * import { defaultWingVaporSettings } from "@aeronautic/wing-vapor";
 *
 * console.log(defaultWingVaporSettings().spanMeters); // 14
 * ```
 */
export const defaultWingVaporSettings = (): WingVaporSettings => ({
  ...defaultVaporAirframe(),
  ...defaultVaporFlight(),
  sideslipRadians: 0,

  // Left out, it is measured from how the aircraft turns
  rollRateRadiansPerSecond: undefined,
  ...defaultVaporAir(),
  ...defaultVaporLook(),
  timeScale: 1,
});
