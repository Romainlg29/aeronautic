import type { CapturedShape, Flight, SceneBackdrop } from "@aeronautic/core";
import type { Object3D } from "three";
import { defaultPuffLook, type PuffLook } from "../look";

/** How badly a point is hit. */
export type DamageLevel = {
  /** How thick its smoke is, 0 none to 1. 1 by default */
  smoke?: number;

  /** How hard it burns, 0 none to 1. 0 by default: smoke alone */
  fire?: number;

  /** How big the hole is, metres: the smoke and the fire start that wide */
  radiusMeters?: number;
};

/** One place the aircraft is hit. */
export type DamagePoint = DamageLevel & {
  /** Where: in the group's frame, metres, or a node of the model */
  at: readonly [number, number, number] | Object3D;

  /**
   * Whether it is moved onto the skin of the captured shape, if it is within
   * a metre of it. true by default: false for a nozzle or a fin
   */
  onSkin?: boolean;
};

/** What `addPoint` gives back. */
export type DamagePointHandle = {
  /** Change how badly it is hit. One left out goes back to its default */
  update: (level: DamageLevel) => void;

  /** Put it out. The smoke it left stays until it fades */
  remove: () => void;
};

/** How the trails behave. Every default is chosen by eye. */
export type DamageShape = {
  /** How long the smoke stays, seconds */
  smokeSeconds: number;

  /** How wide the smoke has grown a second after it left, metres */
  spreadMeters: number;

  /** How long the flames are at speed, metres */
  flameLengthMeters: number;

  /** How fast the hot smoke climbs, m/s */
  riseMetersPerSecond: number;
};

/** How the aircraft moves through the air. */
export type DamageFlight = {
  /** True airspeed, m/s */
  airspeedMetersPerSecond: number;

  /** The angle from the oncoming air to the nose, radians, nose up positive */
  angleOfAttackRadians: number;

  /** How far the oncoming air comes from one side, radians, from the right */
  sideslipRadians: number;
};

/** What can change as it flies. Each one left out is at its default. */
export type DamageSettings = Partial<DamageShape & DamageFlight & PuffLook> & {
  /** How fast its clock runs. 1 by default, real time */
  timeScale?: number;
};

/** How much is drawn. */
export type DamageQuality = {
  /** The most trails at once; past it the oldest smoke goes first */
  points: number;

  /** Puffs of smoke in each trail */
  puffs: number;

  /** Tongues of flame at each point */
  flames: number;

  /** How many points light the scene, with three's point lights */
  lights: number;
};

/**
 * Qualities, by name. `high` is the default.
 */
export const DAMAGE_QUALITY = {
  low: { points: 2, puffs: 60, flames: 6, lights: 0 },
  medium: { points: 4, puffs: 100, flames: 9, lights: 1 },
  high: { points: 6, puffs: 160, flames: 12, lights: 1 },
  ultra: { points: 8, puffs: 260, flames: 16, lights: 2 },
} as const satisfies Record<string, DamageQuality>;

/** A quality preset's name */
export type DamageQualityName = keyof typeof DAMAGE_QUALITY;

/** Which way the aircraft faces, in the group's frame. */
export type DamageFrame = {
  /** Which way it flies. By default -Z */
  forward?: readonly [number, number, number];

  /** Which way is up for it. By default +Y */
  up?: readonly [number, number, number];
};

/** How an aircraft's damage is set up. */
export type DamageOptions = DamageSettings & {
  /** Where it is hit. None by default */
  points?: readonly DamagePoint[];

  /** Which way it faces: by default as `capture` says, or towards -Z */
  frame?: DamageFrame;

  /**
   * The aircraft's shape, from core's `readCapture`: its smoke and flames
   * then follow its skin. The group has to sit where the captured model does
   */
  capture?: CapturedShape | null;

  /** How much is drawn: a preset's name, or the fields over `high` */
  quality?: DamageQualityName | Partial<DamageQuality>;

  /**
   * The flight to read the airspeed and the angles from, every frame. What it
   * gives wins over the settings
   */
  flight?: Flight | null;

  /**
   * The opaque scene drawn in a pass of its own, as core's `createVolumePass`
   * sets up: put `mesh` in `pass.scene` and give `pass.backdrop` here
   */
  backdrop?: SceneBackdrop;
};

/** What there is of it. */
export type DamageState = {
  /** Points hit */
  points: number;

  /** Trails still in the air, some of points already put out */
  trails: number;
};

/**
 * Every setting at its default.
 * @returns A new object
 * @example
 * ```tsx
 * import { defaultDamageSettings } from "@aeronautic/damage";
 *
 * console.log(defaultDamageSettings().smokeSeconds); // 6
 * ```
 */
export const defaultDamageSettings = (): Required<DamageSettings> => ({
  smokeSeconds: 6,
  spreadMeters: 2.6,
  flameLengthMeters: 9,
  riseMetersPerSecond: 3,
  airspeedMetersPerSecond: 200,
  angleOfAttackRadians: 0,
  sideslipRadians: 0,
  timeScale: 1,
  ...defaultPuffLook(),
  lightIntensity: 40,
});

/**
 * A quality by name, or over the default.
 * @param quality A preset's name, or the fields to change
 * @returns The quality
 * @internal
 */
export const resolveDamageQuality = (
  quality?: DamageQualityName | Partial<DamageQuality>,
): DamageQuality =>
  typeof quality === "string"
    ? { ...DAMAGE_QUALITY[quality] }
    : { ...DAMAGE_QUALITY.high, ...quality };
