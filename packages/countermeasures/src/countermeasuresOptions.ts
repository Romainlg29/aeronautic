import type { Flight, SceneBackdrop } from "@aeronautic/core";
import type { Chaff, ChaffName } from "./chaff";
import type { Flare, FlareName } from "./flare";
import { defaultProgram, type Program } from "./program";
import {
  defaultCountermeasuresAir,
  defaultCountermeasuresAirframe,
  defaultCountermeasuresFlight,
  defaultCountermeasuresLook,
  type CountermeasuresAir,
  type CountermeasuresAirframe,
  type CountermeasuresFlight,
  type CountermeasuresLook,
  type CountermeasuresQuality,
  type CountermeasuresQualityName,
  type Dispenser,
} from "./types";

/**
 * Where the aircraft's frame sits on the group, and which way it faces.
 */
export type CountermeasuresFrame = {
  /** Which way the aircraft flies, in the group's frame. By default -Z */
  forward?: readonly [number, number, number];

  /** Which way is up for it. By default +Y */
  up?: readonly [number, number, number];
};

/**
 * What can change as the aircraft flies: what one press lets go, its weight and
 * span, its speed, the air, the light and the eye. Each one left out is at its default.
 */
export type CountermeasuresSettings = Partial<
  Program &
    CountermeasuresAirframe &
    CountermeasuresFlight &
    CountermeasuresAir &
    CountermeasuresLook
> & {
  /** The flare: a real one's name, or its numbers over the MJU-7's */
  flare?: FlareName | Partial<Flare>;

  /** The chaff: a real one's name, or its numbers over the RR-178's */
  chaff?: ChaffName | Partial<Chaff>;

  /** How fast its clock runs. 1 by default, real time */
  timeScale?: number;
};

/**
 * How one aircraft's countermeasures are set up: the settings, and what they
 * hang on.
 */
export type CountermeasuresOptions = CountermeasuresSettings & {
  /** Where they leave from. By default a fighter's two, under the tail */
  dispensers?: readonly Dispenser[];

  frame?: CountermeasuresFrame;

  /** How many may be in the air: a preset's name, or the fields */
  quality?: CountermeasuresQualityName | Partial<CountermeasuresQuality>;

  /**
   * The flight to read the airspeed, the angles and the air from, every frame.
   * What it gives wins over the settings
   */
  flight?: Flight | null;

  /**
   * The opaque scene drawn in a pass of its own, as core's `createVolumePass`
   * sets up: put the meshes in `pass.scene` and give `pass.backdrop` here
   */
  backdrop?: SceneBackdrop;
};

/**
 * What is in the air, and what is still to go.
 */
export type CountermeasuresState = {
  /** Flares burning */
  burning: number;

  /** Cartridges a program has still to let go */
  pending: number;

  /** Smoke trails, some of flares already out */
  smoking: number;

  /** Clouds of chaff */
  chaffClouds: number;
};

/**
 * Every setting at its default.
 * @returns A new object
 * @example
 * ```tsx
 * import { defaultCountermeasuresSettings } from "@aeronautic/countermeasures";
 *
 * console.log(defaultCountermeasuresSettings().salvo); // 4
 * ```
 */
export const defaultCountermeasuresSettings =
  (): Required<CountermeasuresSettings> => ({
    ...defaultProgram(),
    ...defaultCountermeasuresAirframe(),
    ...defaultCountermeasuresFlight(),
    ...defaultCountermeasuresAir(),
    ...defaultCountermeasuresLook(),
    flare: "mju7",
    chaff: "rr178",
    timeScale: 1,
  });
