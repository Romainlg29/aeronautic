import type { SceneBackdrop } from "@aeronautic/core";
import type { Plane } from "three";
import type { WingVapor } from "../WingVapor";
import type { SeaSurface } from "./lifted";

/**
 * What can change as the aircraft flies: the sea and the air over it. Each one
 * left out is at its default.
 */
export type SeaSpraySettings = Partial<SeaSurface> & {
  /** How high the sea is, in the world's y, metres */
  seaY?: number;

  /**
   * The sea as a plane in the world, for one that is not level in y, as on a
   * globe. It wins over `seaY`, and is read every frame
   */
  sea?: Plane | null;

  /** Whether what is under it is water. Over land nothing is lifted */
  isOverWater?: boolean;

  /** How big across the drops are, metres. Smaller ones look thicker */
  dropMeters?: number;

  /** How long the wake blows on one stretch of the sea, seconds. An estimate */
  washSeconds?: number;

  /** The wind, in world space, metres per second: it carries the spray */
  windMetersPerSecond?: readonly [number, number, number];

  /** How turbulent the air is, its dissipation rate ε, m²/s³ */
  turbulenceSquareMetersPerCubicSecond?: number;

  /** How fast its clock runs. 1 by default, real time */
  timeScale?: number;
};

/** How finely the spray is drawn. */
export type SeaSprayQuality = {
  /** The most puffs in the air. The oldest go first */
  puffs: number;

  /** How far apart they are left along the path, metres */
  spacingMeters: number;
};

/** Qualities, by name. `high` is the default. */
export const SEA_SPRAY_QUALITY = {
  low: { puffs: 768, spacingMeters: 2 },
  medium: { puffs: 1536, spacingMeters: 1 },
  high: { puffs: 3072, spacingMeters: 0.5 },
  ultra: { puffs: 6144, spacingMeters: 0.25 },
} as const satisfies Record<string, SeaSprayQuality>;

/** A quality preset's name */
export type SeaSprayQualityName = keyof typeof SEA_SPRAY_QUALITY;

/** How a wing's spray is set up. */
export type SeaSprayOptions = SeaSpraySettings & {
  /** The vapor of the wing that lifts it: its shape, its lift and its light */
  vapor: WingVapor;

  /** How finely it is drawn: a preset's name, or the fields over `high` */
  quality?: SeaSprayQualityName | Partial<SeaSprayQuality>;

  /**
   * The opaque scene drawn in a pass of its own, as core's `createVolumePass`
   * sets up: put `mesh` in `pass.scene` and give `pass.backdrop` here
   */
  backdrop?: SceneBackdrop;
};

/** What the spray is doing. */
export type SeaSprayState = {
  /** Whether the wing is lifting water now */
  isLifting: boolean;
};

/**
 * Every setting at its default: a sea at y = 0, in still air.
 * @returns A new object
 * @example
 * ```tsx
 * import { defaultSeaSpraySettings } from "@aeronautic/wing-vapor";
 *
 * console.log(defaultSeaSpraySettings().dropMeters); // 150 µm
 * ```
 */
export const defaultSeaSpraySettings = (): Required<SeaSpraySettings> => ({
  seaY: 0,
  sea: null,
  isOverWater: true,
  thresholdMetersPerSecond: 0.35,
  liftPerMeter: 0.05,
  dropMeters: 150e-6,
  washSeconds: 1.5,
  windMetersPerSecond: [0, 0, 0],
  turbulenceSquareMetersPerCubicSecond: 0.05,
  timeScale: 1,
});

/**
 * A quality by name, or its fields over `high`.
 * @param quality The name, or the fields
 * @returns Every field
 * @example
 * ```tsx
 * import { resolveSeaSprayQuality } from "@aeronautic/wing-vapor";
 *
 * console.log(resolveSeaSprayQuality("low").puffs); // 768
 * ```
 */
export const resolveSeaSprayQuality = (
  quality: SeaSprayQualityName | Partial<SeaSprayQuality> = "high",
): SeaSprayQuality =>
  typeof quality === "string"
    ? SEA_SPRAY_QUALITY[quality]
    : { ...SEA_SPRAY_QUALITY.high, ...quality };
