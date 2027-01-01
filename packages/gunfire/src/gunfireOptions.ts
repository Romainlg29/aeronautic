import type { Flight, SceneBackdrop } from "@aeronautic/core";
import type { Object3D, Vector3 } from "three";
import type { GunfireSettings } from "./gunfireSettings";

/**
 * One gun's muzzle.
 */
export type Muzzle = {
  /**
   * Where it is: a position in the group's frame, metres, or a node of the
   * model, followed every frame
   */
  at: readonly [number, number, number] | Object3D;

  /**
   * Which way it fires, in the group's frame for a position and in the
   * node's for a node. By default the way the aircraft flies
   */
  direction?: readonly [number, number, number];
};

/**
 * Where the aircraft's frame sits on the group.
 */
export type GunfireFrame = {
  /** Which way the aircraft flies, in the group's frame. By default -Z */
  forward?: readonly [number, number, number];

  /** Which way is up for it. By default +Y */
  up?: readonly [number, number, number];
};

/**
 * How much is drawn.
 */
export type GunfireQuality = {
  /** The most tracers in the air at once; past it the oldest goes first */
  tracers: number;

  /** The most lengths of smoke, twenty a second a muzzle */
  smoke: number;

  /** How many muzzles' flashes light the scene, each a three point light */
  lights: number;
};

/**
 * Qualities, by name. `high` is the default.
 */
export const GUNFIRE_QUALITY = {
  low: { tracers: 32, smoke: 64, lights: 0 },
  medium: { tracers: 64, smoke: 128, lights: 1 },
  high: { tracers: 128, smoke: 256, lights: 1 },
  ultra: { tracers: 256, smoke: 512, lights: 2 },
} as const satisfies Record<string, GunfireQuality>;

/** A quality preset's name */
export type GunfireQualityName = keyof typeof GUNFIRE_QUALITY;

/**
 * A quality by name, or over the default.
 * @param quality A preset's name, or the fields to change
 * @returns The quality
 * @example
 * ```tsx
 * import { resolveGunfireQuality } from "@aeronautic/gunfire";
 *
 * resolveGunfireQuality({ lights: 2 });
 * ```
 */
export const resolveGunfireQuality = (
  quality: GunfireQualityName | Partial<GunfireQuality> = "high",
): GunfireQuality =>
  typeof quality === "string"
    ? { ...GUNFIRE_QUALITY[quality] }
    : { ...GUNFIRE_QUALITY.high, ...quality };

/**
 * Says whether a round hit something on its way from one point to another, in
 * the world, metres. It is called every frame for each round, so make nothing
 * in it, and copy the points to keep them: they are written again for the next.
 */
export type StopRound = (from: Vector3, to: Vector3) => boolean;

/**
 * How one aircraft's guns are set up: the settings, and what they hang on.
 */
export type GunfireOptions = GunfireSettings & {
  /** The muzzles. By default one, on the right of the nose */
  muzzles?: readonly Muzzle[];

  frame?: GunfireFrame;

  /** How much is drawn: a preset's name, or the fields */
  quality?: GunfireQualityName | Partial<GunfireQuality>;

  /**
   * Whether a round hit something this frame: one that did ends there. Every
   * round is asked about, not only the tracers. Look for the hit yourself, and
   * give it to a `BulletImpacts`' `hit()`
   */
  stopRound?: StopRound | null;

  /** The flight read every frame. What it gives wins over the settings */
  flight?: Flight | null;

  /**
   * The opaque scene drawn in a pass of its own, as core's `createVolumePass`
   * sets up: put the meshes in `pass.scene` and give `pass.backdrop` here
   */
  backdrop?: SceneBackdrop;
};

/**
 * What the guns are doing.
 */
export type GunfireState = {
  /** Whether the trigger is held, or a burst is still going */
  firing: boolean;

  /** Tracers burning */
  tracers: number;

  /** Whether any smoke is left in the air */
  smoking: boolean;
};
