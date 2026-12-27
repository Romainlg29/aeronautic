import type { Flight, SceneBackdrop } from "@aeronautic/core";
import {
  defaultRotorAir,
  defaultRotorFlight,
  defaultRotorGeometry,
  defaultRotorGround,
  defaultRotorLook,
  type RotorAir,
  type RotorEffects,
  type RotorFlight,
  type RotorGeometry,
  type RotorGround,
  type RotorLook,
  type RotorQuality,
  type RotorQualityName,
} from "./types";

/** Where the rotor's frame sits on the group, and which way it faces. */
export type RotorFrame = {
  /** Which way the aircraft flies, in the group's frame. By default -Z */
  forward?: readonly [number, number, number];

  /** Which way the rotor lifts. By default +Y */
  up?: readonly [number, number, number];
};

/**
 * What can change as the rotor turns: its size, its speed, the air, the
 * ground and the light. Each one left out is at its default.
 */
export type RotorSettings = Partial<
  RotorGeometry & RotorFlight & RotorAir & RotorGround & RotorLook
> & {
  /** How fast its clock runs. 1 by default, real time */
  timeScale?: number;
};

/** How one rotor is set up: the settings, and what it hangs on. */
export type RotorOptions = RotorSettings & {
  frame?: RotorFrame;

  /** What is drawn. All of it by default */
  effects?: Partial<RotorEffects>;

  /** How finely: a preset's name, or the fields. `high` by default */
  quality?: RotorQualityName | Partial<RotorQuality>;

  /**
   * The flight to read the airspeed, the angles, the load factor and the air
   * from, every frame. What it gives wins over the settings
   */
  flight?: Flight | null;

  /**
   * The opaque scene drawn in a pass of its own, as core's `createVolumePass`
   * sets up: put `cloud` and `vortices` in `pass.scene` and give
   * `pass.backdrop` here
   */
  backdrop?: SceneBackdrop;
};

/** What the rotor comes to: its lift, its downwash and what that lifts. */
export type RotorState = {
  /** What it lifts with, newtons: no more than its blades can */
  thrustNewtons: number;

  /** How fast it draws the air through its disc, metres per second */
  inducedMetersPerSecond: number;

  /** How fast the air runs out along the ground at its fastest */
  outwashMetersPerSecond: number;

  /** How high its hub is over the ground, metres, to the nearest quarter */
  heightMeters: number;

  /** What it lifts off the ground, kilograms a second */
  liftedKilogramsPerSecond: number;

  /** How strongly each tip's vortex turns, square metres per second */
  tipCirculation: number;

  /** Whether the tips' vortices condense */
  vorticesCondense: boolean;
};

/**
 * Every setting at its default.
 * @returns A new object
 * @example
 * ```tsx
 * import { defaultRotorSettings } from "@aeronautic/rotor";
 *
 * console.log(defaultRotorSettings().blades); // 4
 * ```
 */
export const defaultRotorSettings = (): Required<RotorSettings> => ({
  ...defaultRotorGeometry(),
  ...defaultRotorFlight(),
  ...defaultRotorAir(),
  ...defaultRotorGround(),
  ...defaultRotorLook(),
  timeScale: 1,
});
