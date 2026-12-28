import type { CapturedShape, SceneBackdrop } from "@aeronautic/core";
import type { Object3D } from "three";
import { defaultPuffLook, type PuffLook } from "../look";

/**
 * How an explosion goes off. Every default is chosen by eye.
 */
export type ExplosionShape = {
  /** How far the fireball reaches, metres */
  radiusMeters: number;

  /** How long the first flash lasts, seconds */
  flashSeconds: number;

  /** How bright the flash is against the fire. 0 for none */
  flashBrightness: number;

  /** How long the fireball burns before it is all smoke, seconds */
  fireSeconds: number;

  /** How long the smoke stays, seconds */
  smokeSeconds: number;

  /** How fast the hot smoke climbs, m/s */
  riseMetersPerSecond: number;

  /** How long what the explosion was carried by takes to die off, seconds */
  slowSeconds: number;

  /** Which way the air moves in the scene, m/s, world axes */
  windMetersPerSecond: readonly [number, number, number];
};

/**
 * What can change while explosions go off. Each one left out is at its
 * default.
 */
export type ExplosionsSettings = Partial<ExplosionShape & PuffLook> & {
  /** How fast its clock runs. 1 by default, real time */
  timeScale?: number;
};

/** How much is drawn. */
export type ExplosionsQuality = {
  /** The most at once; past it the oldest goes first */
  explosions: number;

  /** Balls of fire and smoke in each */
  puffs: number;

  /** Burning pieces thrown out of each, trailing smoke */
  debris: number;

  /** Sparks thrown out of each */
  sparks: number;

  /**
   * How many of the newest light the scene, with three's point lights. Each
   * costs every lit pixel of the scene a light
   */
  lights: number;
};

/**
 * Qualities, by name. `high` is the default.
 */
export const EXPLOSIONS_QUALITY = {
  low: { explosions: 4, puffs: 14, debris: 3, sparks: 8, lights: 0 },
  medium: { explosions: 6, puffs: 22, debris: 5, sparks: 16, lights: 1 },
  high: { explosions: 8, puffs: 32, debris: 7, sparks: 28, lights: 1 },
  ultra: { explosions: 16, puffs: 48, debris: 10, sparks: 48, lights: 2 },
} as const satisfies Record<string, ExplosionsQuality>;

/** A quality preset's name */
export type ExplosionsQualityName = keyof typeof EXPLOSIONS_QUALITY;

/** How the explosions are set up. */
export type ExplosionsOptions = ExplosionsSettings & {
  /** How much is drawn: a preset's name, or the fields over `high` */
  quality?: ExplosionsQualityName | Partial<ExplosionsQuality>;

  /**
   * The opaque scene drawn in a pass of its own, as core's `createVolumePass`
   * sets up: put `mesh` in `pass.scene` and give `pass.backdrop` here
   */
  backdrop?: SceneBackdrop;
};

/** An aircraft that blows up. */
export type ExplodedAircraft = {
  /** The model the shape was captured from, where it is in the scene */
  object: Object3D;

  /** Its shape, from core's `readCapture` */
  capture: CapturedShape;
};

/** One explosion to set off. */
export type Explosion = {
  /**
   * Where, in the group's frame, metres. By default its origin, or the middle
   * of the `aircraft`
   */
  position?: readonly [number, number, number];

  /**
   * What blows up. The fireball is then sized to it, in place of
   * `radiusMeters`, and its pieces come off its wings and its body
   */
  aircraft?: ExplodedAircraft;

  /** How big, against `radiusMeters` or the `aircraft`'s size. 1 by default */
  scale?: number;

  /**
   * How fast what blew up was going, m/s, world axes: the fireball carries
   * on with it, slowing. Still by default
   */
  velocityMetersPerSecond?: readonly [number, number, number];

  /** The same seed is the same explosion. Drawn at random by default */
  seed?: number;
};

/** What is going off. */
export type ExplosionsState = {
  /** Explosions whose smoke is still there */
  active: number;
};

/**
 * Every setting at its default.
 * @returns A new object
 * @example
 * ```tsx
 * import { defaultExplosionsSettings } from "@aeronautic/damage";
 *
 * console.log(defaultExplosionsSettings().radiusMeters); // 12
 * ```
 */
export const defaultExplosionsSettings = (): Required<ExplosionsSettings> => ({
  radiusMeters: 12,
  flashSeconds: 0.22,
  flashBrightness: 2.5,
  fireSeconds: 1.7,
  smokeSeconds: 9,
  riseMetersPerSecond: 3,
  slowSeconds: 0.7,
  windMetersPerSecond: [0, 0, 0],
  timeScale: 1,
  ...defaultPuffLook(),
  lightIntensity: 4000,
});

/**
 * A quality by name, or over the default.
 * @param quality A preset's name, or the fields to change
 * @returns The quality
 * @internal
 */
export const resolveExplosionsQuality = (
  quality?: ExplosionsQualityName | Partial<ExplosionsQuality>,
): ExplosionsQuality =>
  typeof quality === "string"
    ? { ...EXPLOSIONS_QUALITY[quality] }
    : { ...EXPLOSIONS_QUALITY.high, ...quality };
