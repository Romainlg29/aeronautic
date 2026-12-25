import type { FlightValues } from "@aeronautic/core";
import { type Matrix4, type Vector2, Vector3 } from "three";
import { calibratedAirspeed } from "./airspeed";
import type { HudSettings } from "./hudOptions";

// What the symbols are drawn from, worked out once a frame
// See docs/design/hud.md

/** Nearer to straight up or down than this, north is where it last was */
const LEAST_LEVEL = 1e-6;

/** A direction this far off the boresight, 78°, has no place on the plane */
const LEAST_FORWARD = 0.2;

/** @hot */
const lengthOf = (x: number, y: number) => Math.sqrt(x * x + y * y);

/**
 * How far from the field's edges the middle of the ladder is kept, clear of
 * the scales round it
 * @internal
 */
export const LADDER_MARGIN = { x: 0.12, y: 0.075 } as const;

/** @hot */
const clamp = (value: number, least: number, most: number) =>
  Math.min(Math.max(value, least), most);

const upward = new Vector3();
const northward = new Vector3();
const eastward = new Vector3();
const offset = new Vector3();

/**
 * What the aircraft is doing, as a HUD's symbols read it: its attitude, where
 * it is going and the field it is seen in. Written in place every frame.
 * @example
 * ```tsx
 * import { Hud } from "@aeronautic/hud";
 *
 * const hud = new Hud();
 *
 * hud.addSymbol({
 *   draw: (pen, situation) => {
 *     if (situation.flight.gear > 0.5) {
 *       pen.text("GEAR", 0, situation.fieldBottom + 0.02);
 *     }
 *   },
 * });
 * ```
 */
export class HudSituation {
  /** The flight's values */
  flight!: Readonly<FlightValues>;

  /** The settings, every one filled in */
  settings!: Readonly<Required<HudSettings>>;

  /** The nose above the horizon, the right wing down, and clockwise of north */
  pitchRadians = 0;
  bankRadians = 0;
  headingRadians = 0;

  /** Where the aircraft is going, in the pen's plane */
  flightPathX = 0;
  flightPathY = 0;

  /** The same, clockwise of north, and above the horizon */
  trackRadians = 0;
  climbRadians = 0;

  /** The airspeed the settings ask for, metres a second */
  airspeedMetersPerSecond = 0;

  /** The most it has pulled since it was reset, g */
  peakLoadFactor = 1;

  /** The edges of the field of view, in the pen's plane */
  fieldLeft = 0;
  fieldRight = 0;
  fieldBottom = 0;
  fieldTop = 0;

  /** The bearing the ladder's middle is on. @internal */
  _ladderRadians = 0;

  /** The aircraft's axes in the world, of unit length */
  readonly right = new Vector3(1, 0, 0);
  readonly up = new Vector3(0, 1, 0);
  readonly aft = new Vector3(0, 0, 1);

  /** Where the pilot's eye is in the world */
  readonly eye = new Vector3();

  // East, north and up where it is, as the aircraft's right, up and forward
  /** @internal */
  readonly _east = new Vector3(1, 0, 0);
  /** @internal */
  readonly _north = new Vector3(0, 0, 1);
  /** @internal */
  readonly _zenith = new Vector3(0, 1, 0);

  /** The middle of the field, height above the boresight, in the pen's plane */
  get fieldMiddle(): number {
    return (this.fieldBottom + this.fieldTop) / 2;
  }

  /**
   * Find where a point of the world is seen, to put a symbol on it.
   * @param point The point, in the world
   * @param target Written: its place in the pen's plane
   * @returns Whether it is ahead. If not, `target` is left as it was
   * @hot
   */
  project(point: Vector3, target: Vector2): boolean {
    offset.subVectors(point, this.eye);

    const ahead = -offset.dot(this.aft);

    if (ahead <= LEAST_FORWARD * offset.length()) return false;

    target.set(offset.dot(this.right) / ahead, offset.dot(this.up) / ahead);

    return true;
  }

  /**
   * Find where a bearing and an elevation are seen, and from there so far
   * level to the right and so far up: a line of the pitch ladder.
   * @param target x and y in the pen's plane; z is how much of it is ahead
   * @hot
   * @internal
   */
  _look(
    bearing: number,
    elevation: number,
    offset: Readonly<Vector2>,
    target: Vector3,
  ) {
    const level = Math.cos(elevation) - offset.y * Math.sin(elevation);
    const rise = Math.sin(elevation) + offset.y * Math.cos(elevation);
    const sine = Math.sin(bearing);
    const cosine = Math.cos(bearing);

    target
      .set(0, 0, 0)
      .addScaledVector(this._north, level * cosine - offset.x * sine)
      .addScaledVector(this._east, level * sine + offset.x * cosine)
      .addScaledVector(this._zenith, rise);

    const ahead = Math.max(target.z, LEAST_FORWARD);

    target.x /= ahead;
    target.y /= ahead;
  }

  /**
   * Work the frame out.
   * @param world The aircraft's frame in the world: right, up and aft, the eye
   *   at its origin
   * @hot
   * @internal
   */
  _update(world: Matrix4) {
    this.right.setFromMatrixColumn(world, 0).normalize();
    this.up.setFromMatrixColumn(world, 1).normalize();
    this.aft.setFromMatrixColumn(world, 2).normalize();
    this.eye.setFromMatrixPosition(world);

    this.readField();
    this.readCompass();
    this.readFlightPath();
    this.readLadder();

    const { mach, pressurePascals, loadFactor } = this.flight;

    this.airspeedMetersPerSecond =
      this.settings.airspeedReference === "true"
        ? this.flight.airspeedMetersPerSecond
        : calibratedAirspeed(mach, pressurePascals);
    this.peakLoadFactor = Math.max(this.peakLoadFactor, loadFactor);
  }

  /** @hot */
  protected readField() {
    const {
      horizontalFieldOfViewRadians: wide,
      verticalFieldOfViewRadians: high,
      fieldElevationRadians: elevation,
    } = this.settings;

    this.fieldRight = Math.tan(wide / 2);
    this.fieldLeft = -this.fieldRight;
    this.fieldBottom = Math.tan(elevation - high / 2);
    this.fieldTop = Math.tan(elevation + high / 2);
  }

  /**
   * The attitude, from the aircraft's axes against the world's.
   * @hot
   */
  protected readCompass() {
    const { worldUp, worldNorth } = this.settings;

    upward.set(worldUp[0], worldUp[1], worldUp[2]).normalize();
    northward.set(worldNorth[0], worldNorth[1], worldNorth[2]);
    northward.addScaledVector(upward, -northward.dot(upward)).normalize();
    eastward.crossVectors(northward, upward);

    this.toAircraft(eastward, this._east);
    this.toAircraft(northward, this._north);
    this.toAircraft(upward, this._zenith);

    const nose = lengthOf(this._east.z, this._north.z);

    this.pitchRadians = Math.atan2(this._zenith.z, nose);

    if (nose < LEAST_LEVEL) return;

    this.bankRadians = Math.atan2(-this._zenith.x, this._zenith.y);
    this.headingRadians = Math.atan2(this._east.z, this._north.z);
  }

  /**
   * Where it is going: the oncoming air's angles, turned round.
   * @hot
   */
  protected readFlightPath() {
    const { angleOfAttackRadians: attack, sideslipRadians: slip } = this.flight;
    const x = Math.sin(slip);
    const y = -Math.sin(attack) * Math.cos(slip);
    const z = Math.cos(attack) * Math.cos(slip);
    const ahead = Math.max(z, LEAST_FORWARD);

    this.flightPathX = x / ahead;
    this.flightPathY = y / ahead;

    offset.set(x, y, z);

    const east = offset.dot(this._east);
    const north = offset.dot(this._north);
    const level = lengthOf(east, north);

    this.climbRadians = Math.atan2(offset.dot(this._zenith), level);

    if (level > LEAST_LEVEL) this.trackRadians = Math.atan2(east, north);
  }

  /**
   * The ladder keeps to the flight path, and to the field when that has left
   * it: in a hard pull it would go with it.
   * @hot
   */
  protected readLadder() {
    offset.set(
      clamp(
        this.flightPathX,
        this.fieldLeft + LADDER_MARGIN.x,
        this.fieldRight - LADDER_MARGIN.x,
      ),
      clamp(
        this.flightPathY,
        this.fieldBottom + LADDER_MARGIN.y,
        this.fieldTop - LADDER_MARGIN.y,
      ),
      1,
    );

    const east = offset.dot(this._east);
    const north = offset.dot(this._north);

    if (lengthOf(east, north) > LEAST_LEVEL) {
      this._ladderRadians = Math.atan2(east, north);
    }
  }

  /** @hot */
  protected toAircraft(world: Vector3, target: Vector3) {
    target.set(world.dot(this.right), world.dot(this.up), -world.dot(this.aft));
  }
}
