import type { Flight, MoistAir, SceneBackdrop } from "@aeronautic/core";
import type { Object3D } from "three";
import {
  defaultContrailAir,
  defaultContrailLook,
  type ContrailAir,
  type ContrailLook,
} from "../types";

/**
 * How finely missiles' smoke is drawn.
 */
export type MissileSmokeQuality = {
  /** The most trails in the air at once. Past it the oldest goes */
  missiles: number;

  /** The most puffs along each. Fewer and each is bigger, the trail smoother */
  puffs: number;

  /**
   * The age from which smoke is drawn with fewer, bigger puffs, seconds: half
   * as many from twice that age, a quarter from four times. Infinity never
   */
  thinningAfterSeconds: number;
};

/**
 * Qualities, by name. `high` is the default.
 */
export const MISSILE_SMOKE_QUALITY = {
  low: { missiles: 4, puffs: 1024, thinningAfterSeconds: 6 },
  medium: { missiles: 8, puffs: 2048, thinningAfterSeconds: 6 },
  high: { missiles: 8, puffs: 4096, thinningAfterSeconds: 6 },
  ultra: { missiles: 8, puffs: 8192, thinningAfterSeconds: Infinity },
} as const satisfies Record<string, MissileSmokeQuality>;

/** A missile smoke quality's name */
export type MissileSmokeQualityName = keyof typeof MISSILE_SMOKE_QUALITY;

/**
 * The day the missiles fly in, and the light on their smoke. Each one left out
 * is at its default.
 */
export type MissileSmokeSettings = Partial<ContrailAir & ContrailLook> & {
  /**
   * The air's turbulence, its dissipation rate ε, m²/s³: how fast it spreads
   * old smoke. 10⁻² on a rough afternoon near the ground, 10⁻⁴ high up
   */
  turbulenceSquareMetersPerCubicSecond?: number;

  /** The wind, in world space, m/s: it carries the smoke */
  windMetersPerSecond?: readonly [number, number, number];

  /** How long smoke is drawn, seconds. Half a minute by default */
  smokeSeconds?: number;

  /** How fast its clock runs. 1 by default, real time, and 0 a paused game */
  timeScale?: number;
};

/**
 * How missiles' smoke is set up: its settings, and what it hangs on.
 */
export type MissileSmokeOptions = MissileSmokeSettings & {
  /**
   * What stands still in the air: the smoke is laid in its frame. Left out, the
   * world's own. A game that shifts its world gives the group it shifts
   */
  object?: Object3D | null;

  /** How finely: a preset's name, or the fields. `high` by default */
  quality?: MissileSmokeQualityName | Partial<MissileSmokeQuality>;

  /**
   * The opaque scene drawn in a pass of its own, as core's `createVolumePass`
   * sets up: put `mesh` in `pass.scene` and give `pass.backdrop` here
   */
  backdrop?: SceneBackdrop;

  /**
   * A flight to read the altitude and the day from, every frame: the
   * launching aircraft's. What it gives wins over the settings
   */
  flight?: Flight | null;
};

/**
 * What missiles' smoke comes to now.
 */
export type MissileSmokeState = {
  /** The air the smoke is in */
  air: MoistAir;

  /** How many motors burn */
  burning: number;

  /** How many trails are in the air, the burning ones' too */
  trails: number;
};

/**
 * A clear day at 3000 m, dry enough that only the motor's own smoke shows.
 * @returns A new object
 * @example
 * ```tsx
 * import { defaultMissileSmokeSettings } from "@aeronautic/contrails";
 *
 * console.log(defaultMissileSmokeSettings().smokeSeconds); // 30
 * ```
 */
export const defaultMissileSmokeSettings =
  (): Required<MissileSmokeSettings> => ({
    ...defaultContrailAir(),
    ...defaultContrailLook(),
    altitudeMeters: 3_000,
    relativeHumidity: 0.5,

    // Alumina a micron across, less forward than ice. An estimate
    anisotropy: 0.7,
    turbulenceSquareMetersPerCubicSecond: 1e-3,
    windMetersPerSecond: [0, 0, 0],
    smokeSeconds: 30,
    timeScale: 1,
  });

/**
 * A quality by name, or over the default.
 * @param quality A preset's name, or the fields to change
 * @returns The quality
 * @internal
 */
export const resolveMissileSmokeQuality = (
  quality?: MissileSmokeQualityName | Partial<MissileSmokeQuality>,
): MissileSmokeQuality =>
  typeof quality === "string"
    ? { ...MISSILE_SMOKE_QUALITY[quality] }
    : { ...MISSILE_SMOKE_QUALITY.high, ...quality };
