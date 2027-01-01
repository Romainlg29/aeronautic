import type { SceneBackdrop } from "@aeronautic/core";
import type { Object3D } from "three";
import type { BulletImpactsSettings } from "./bulletImpactsSettings";

/** What a round can hit: sparks fly from metal, dust from soil, spray from water. */
export type ImpactSurface = "metal" | "soil" | "water";

/** One round's hit, as the app found it. */
export type BulletHit = {
  /** What was hit */
  surface: ImpactSurface;

  /** Where, metres, in the group's frame or in `object`'s. Its origin by default */
  position?: readonly [number, number, number];

  /** Which way the surface faces there, in the same frame. Up by default */
  normal?: readonly [number, number, number];

  /**
   * Which way the round was flying, in the same frame: the sparks glance off
   * along it. Straight into the surface by default
   */
  direction?: readonly [number, number, number];

  /**
   * What was hit, when `position`, `normal` and `direction` are in its own
   * frame: an aircraft, say. Read once, as it is hit
   */
  object?: Object3D;

  /** How fast what was hit is going, m/s, world axes. Still by default */
  velocityMetersPerSecond?: readonly [number, number, number];

  /** How big, against the settings' sizes. 1 by default */
  scale?: number;
};

/** How much is drawn. */
export type BulletImpactsQuality = {
  /** The most sparks in the air at once; past it the oldest goes first */
  sparks: number;

  /** The most jets of dust, water and smoke at once, as the sparks */
  jets: number;

  /** Sparks from each hit on metal */
  sparksPerHit: number;

  /** Jets from each hit on soil or water */
  jetsPerHit: number;
};

/**
 * Qualities, by name. `high` is the default.
 */
export const BULLET_IMPACTS_QUALITY = {
  low: { sparks: 96, jets: 192, sparksPerHit: 6, jetsPerHit: 6 },
  medium: { sparks: 192, jets: 512, sparksPerHit: 10, jetsPerHit: 9 },
  high: { sparks: 384, jets: 1024, sparksPerHit: 16, jetsPerHit: 14 },
  ultra: { sparks: 768, jets: 2048, sparksPerHit: 28, jetsPerHit: 20 },
} as const satisfies Record<string, BulletImpactsQuality>;

/** A quality preset's name */
export type BulletImpactsQualityName = keyof typeof BULLET_IMPACTS_QUALITY;

/** How the impacts are set up. */
export type BulletImpactsOptions = BulletImpactsSettings & {
  /** How much is drawn: a preset's name, or the fields over `high` */
  quality?: BulletImpactsQualityName | Partial<BulletImpactsQuality>;

  /**
   * The opaque scene drawn in a pass of its own, as core's `createVolumePass`
   * sets up: put the meshes in `pass.scene` and give `pass.backdrop` here
   */
  backdrop?: SceneBackdrop;
};

/** What the impacts are doing. */
export type BulletImpactsState = {
  /** Whether anything is left of any hit */
  active: boolean;
};

/**
 * A quality by name, or over the default.
 * @param quality A preset's name, or the fields to change
 * @returns The quality
 * @internal
 */
export const resolveBulletImpactsQuality = (
  quality: BulletImpactsOptions["quality"] = "high",
): BulletImpactsQuality =>
  typeof quality === "string"
    ? { ...BULLET_IMPACTS_QUALITY[quality] }
    : { ...BULLET_IMPACTS_QUALITY.high, ...quality };
