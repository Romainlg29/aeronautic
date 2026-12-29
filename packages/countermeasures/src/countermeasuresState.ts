import { type Vector3, type Vector2, Object3D } from "three";
import type { Grain, FlareLight } from "./flare";
import type { DispenserMount } from "./types";
import type { WakeSection } from "./wake";

/**
 * One flare in the air
 * @internal
 */
export type Burning = {
  /** Where it is from the group's origin, world axes, metres */
  position: Vector3;

  /** Its velocity through the air, world axes, m/s */
  velocity: Vector3;

  /** The wake it is flying through, and its wind there, world axes, m/s */
  section: WakeSection | null;
  wash: Vector3;

  /** How long since it left, seconds: it lights a moment later */
  ageSeconds: number;

  /** Its grain and its flame now */
  grain: Grain;
  light: FlareLight;

  /** The share of its full light it gives, as it catches and dies down */
  strength: number;

  /** The smoke it is leaving */
  smoke: Smoke;

  /** What an app sees of it */
  seen: {
    position: Vector3;
    velocity: Vector3;
    ageSeconds: number;
    radiusMeters: number;
    lit: boolean;
  };
};

/**
 * One flare's smoke, in the air
 * @internal
 */
export type Smoke = {
  /**
   * The points the flare left it at, from the group's origin in world axes
   * less the air's drift then, metres, carried by the wake since: the drift
   * now puts them where they are
   */
  points: Float64Array;

  /** When each was laid, on the clock, seconds */
  bornSeconds: Float64Array;

  /** The smoke there a metre of its path, kg/m */
  lineKilogramsPerMeter: Float64Array;

  /** How fast the flare flew there, m/s: how far apart its puffs are */
  speedMetersPerSecond: Float64Array;

  /** The push its drag gave the air there, over the density, m³/s */
  pushCubicMetersPerSecond: Float64Array;

  /** How long until its flare was to lay the next, seconds */
  spanSeconds: Float64Array;

  /** How many puffs are left from each to the next, and in all */
  puffs: Uint16Array;
  puffCount: number;

  /** Added to its puffs' names, so no two trails billow alike */
  nameOffset: number;

  /** Its σ when laid, metres: the flame's width */
  sigma0Meters: Float64Array;

  /** The wake each was laid in */
  sections: (WakeSection | null)[];

  /** How many there are */
  count: number;

  /** Its flare while it burns, the trail's head */
  flare: Burning | null;

  /** How long its flare will have burnt when it lays the next, seconds */
  nextSeconds: number;
};

/**
 * One cartridge's chaff, in the air
 * @internal
 */
export type Cloud = {
  /**
   * Where it was let go, from the group's origin in world axes less the
   * air's drift then, metres, and carried by the wake since
   */
  position: Vector3;

  /** The wake it was let go in */
  section: WakeSection | null;

  /** Which way the airstream laid it, along its throw through the air */
  direction: Vector3;

  /** How long it is once bloomed, ±2σ, metres */
  lengthMeters: number;

  /** When it left, on the clock, seconds */
  bornSeconds: number;

  /** Its own seed for its glints */
  seed: number;

  /** The camera from it the frame before, to know how fast it is turning */
  seen: Vector3;

  /** The frame that was, or -1 */
  seenFrame: number;
};

/**
 * What of the renderer the countermeasures read
 * @internal
 */
export type Renderer = {
  info: { frame: number };
  getDrawingBufferSize: (target: Vector2) => Vector2;

  /** The camera's exposure, applied before the tone curve */
  toneMappingExposure?: number;
};

/**
 * Whether a mount is a position rather than a node.
 * @param at The mount
 * @returns Whether it is three numbers
 * @internal
 */
export const isPosition = (
  at: DispenserMount,
): at is readonly [number, number, number] => !(at instanceof Object3D);
