import type { Flight, SceneBackdrop } from "@aeronautic/core";
import {
  defaultTireAir,
  defaultTireLook,
  defaultTireRunway,
  type Tire,
  type TireAir,
  type TireLook,
  type TireQuality,
  type TireQualityName,
  type TireRunway,
} from "./types";

/**
 * What can change as the aircraft lands: the runway, the air and the light.
 * Each one left out is at its default.
 */
export type TiresSettings = Partial<TireRunway & TireAir & TireLook> & {
  /** How fast its clock runs. 1 by default, real time */
  timeScale?: number;
};

/**
 * How one aircraft's tires are set up: the settings, and what they hang on.
 */
export type TiresOptions = TiresSettings & {
  /** The tires. By default a fighter's three */
  tires?: readonly Tire[];

  /** How finely they are drawn: a preset's name, or the fields */
  quality?: TireQualityName | Partial<TireQuality>;

  /** The flight to read the air's density from, over `altitudeMeters` */
  flight?: Flight | null;

  /**
   * The opaque scene drawn in a pass of its own, as core's `createVolumePass`
   * sets up: put `mesh` in `pass.scene` and give `pass.backdrop` here
   */
  backdrop?: SceneBackdrop;
};

/**
 * What the tires are doing.
 */
export type TiresState = {
  /** How many are on the ground */
  tiresOnGround: number;

  /** How many times a tire has come down on it: a sound's cue */
  touchdowns: number;

  /** Whether one of them is sliding on the water, not turning with the runway */
  isHydroplaning: boolean;
};

/**
 * Every setting at its default.
 * @returns A new object
 * @example
 * ```tsx
 * import { defaultTiresSettings } from "@aeronautic/tires";
 *
 * console.log(defaultTiresSettings().dryFriction); // 0.5
 * ```
 */
export const defaultTiresSettings = (): Required<TiresSettings> => ({
  ...defaultTireRunway(),
  ...defaultTireAir(),
  ...defaultTireLook(),
  timeScale: 1,
});

/**
 * A fighter's three tires, on its wheels at y = 0.
 * @returns New tires
 * @internal
 */
export const defaultTires = (): Tire[] => [
  { at: [-1.4, 0.38, 2.5] },
  { at: [1.4, 0.38, 2.5] },
  {
    at: [0, 0.28, -6],
    radiusMeters: 0.28,
    widthMeters: 0.17,
    loadNewtons: 15e3,
  },
];
