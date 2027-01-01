import { Vector3, type Matrix4, type Plane } from "three";
import { sideLoading } from "../field/tipVortices";
import type { CarriedLift, VaporState } from "../vaporTypes";
import { SHAPE_STATIONS, stationSpan } from "@aeronautic/core";
import { liftedSpray, type SeaSurface } from "./lifted";

// The wind a wing's wake makes along the sea under it
// See docs/design/wing-vapor.md, "The spray a low pass lifts"

/** Lines the wake of each wing is cut in, out along it */
const LINES_PER_SIDE = 12;
const LINES = LINES_PER_SIDE * 2;

/** Strips of sea the wind is worked out on, across the path */
const LANES = 48;

/** A line nearer the water than this is in its waves */
const LEAST_HEIGHT_METERS = 0.5;

/** Higher than this many spans, nothing reaches the sea */
const HIGHEST_SPANS = 3;

/** How far past the wing the sea is looked at, in its heights */
const REACH_HEIGHTS = 3;

const point = new Vector3();

/**
 * The wind a straight vortex makes along the water under it. The water lets
 * none through, as if a mirror image turned the other way below it.
 * @param circulationSquareMetersPerSecond How strong it is
 * @param heightMeters How high it is
 * @param offsetMeters How far to its side
 * @returns Metres per second, across the vortex
 * @example
 * ```tsx
 * import { surfaceWind } from "@aeronautic/wing-vapor/physics";
 *
 * console.log(surfaceWind(170, 3, 0)); // 18 m/s right under it
 * ```
 * @hot
 */
export const surfaceWind = (
  circulationSquareMetersPerSecond: number,
  heightMeters: number,
  offsetMeters: number,
): number =>
  (circulationSquareMetersPerSecond * heightMeters) /
  (Math.PI * (heightMeters * heightMeters + offsetMeters * offsetMeters));

/**
 * What of the sea under a wing its wake blows on, and how much it lifts.
 * @internal
 */
export class SeaWash {
  /** Lifted off each metre of the path a second, kilograms */
  liftedKilogramsPerMeterSecond = 0;

  /** How high the lowest of the wing is, metres */
  lowestMeters = Number.POSITIVE_INFINITY;

  /** Where the strips start, across the path from the aircraft, and how wide */
  firstMeters = 0;
  laneMeters = 1;

  /** The wind along each strip, to the right of the path positive */
  readonly winds = new Float32Array(LANES);

  protected readonly _lifted = new Float64Array(LANES);
  protected readonly _strengths = new Float64Array(LINES);
  protected readonly _heights = new Float64Array(LINES);
  protected readonly _offsets = new Float64Array(LINES);

  /**
   * Work the wake out for a frame.
   * @param state The wing, its lift and its air
   * @param toWorld The airframe's canonical frame in the world
   * @param sea The water's surface
   * @param right Across the path along the water, to its right
   * @hot
   */
  follow(
    state: VaporState,
    toWorld: Matrix4,
    sea: Plane,
    right: Readonly<Vector3>,
  ) {
    this.liftedKilogramsPerMeterSecond = 0;
    this.shed(state);
    this.place(state, toWorld, sea, right);
  }

  /**
   * Blow on the strips, and add up what they lift.
   * @param state The wing and its air
   * @param surface The sea
   * @hot
   */
  blow({ air, shape }: VaporState, surface: SeaSurface) {
    if (this.lowestMeters > HIGHEST_SPANS * 2 * shape.semispanMeters) return;

    let total = 0;

    for (let lane = 0; lane < LANES; lane++) {
      const across = this.firstMeters + (lane + 0.5) * this.laneMeters;
      let wind = 0;

      for (let line = 0; line < LINES; line++) {
        wind += surfaceWind(
          this._strengths[line],
          this._heights[line],
          across - this._offsets[line],
        );
      }

      this.winds[lane] = wind;
      total +=
        liftedSpray(wind, surface, air.densityKilogramsPerCubicMeter) *
        this.laneMeters;
      this._lifted[lane] = total;
    }

    this.liftedKilogramsPerMeterSecond = total;
  }

  /**
   * Which strip a share of what is lifted comes from.
   * @param share 0 to 1
   * @returns The strip
   * @hot
   */
  laneAt(share: number): number {
    const wanted = share * this.liftedKilogramsPerMeterSecond;
    let lane = 0;

    while (lane < LANES - 1 && this._lifted[lane] < wanted) lane++;

    return lane;
  }

  /**
   * What each stretch of the wing leaves in its wake: how much its lift falls
   * off over it. The right wing's turn one way, the left's the other.
   * @hot
   */
  protected shed(state: VaporState) {
    const { air, carried, field, flight, shape } = state;
    const speed = Math.max(field.speedMetersPerSecond, 1);

    if (carried) {
      this.shedCarried(carried, speed);

      return;
    }

    // Kutta and Joukowski, over the span: L = ρ V Γ b
    const mean =
      flight.liftNewtons /
      (air.densityKilogramsPerCubicMeter * speed * 2 * shape.semispanMeters);

    for (let line = 0; line < LINES; line++) {
      const side = line < LINES_PER_SIDE ? 1 : -1;
      const step = line % LINES_PER_SIDE;
      const inner = stationOf(step);
      const outer = stationOf(step + 1);
      const fallen =
        shape.loading[inner] -
        (step === LINES_PER_SIDE - 1 ? 0 : shape.loading[outer]);

      // The canonical +z is the left wing
      const span = -side * stationSpan(shape, outer);

      this._strengths[line] = side * mean * fallen * sideLoading(field, span);
    }
  }

  /**
   * The same where the flow was solved: each station's circulation is its own,
   * Γ = V (c c_l) / 2, and a wing whose elevon is down leaves more.
   * @hot
   */
  protected shedCarried(
    { positive, negative }: CarriedLift,
    speedMetersPerSecond: number,
  ) {
    for (let line = 0; line < LINES; line++) {
      const isRight = line < LINES_PER_SIDE;

      // The canonical +z is the left wing
      const carried = isRight ? negative : positive;
      const step = line % LINES_PER_SIDE;
      const outer =
        step === LINES_PER_SIDE - 1 ? 0 : carried[stationOf(step + 1)];
      const fallen = carried[stationOf(step)] - outer;

      this._strengths[line] =
        ((isRight ? 1 : -1) * speedMetersPerSecond * fallen) / 2;
    }
  }

  /** Where each line leaves the wing, over the sea. @hot */
  protected place(
    { shape }: VaporState,
    toWorld: Matrix4,
    sea: Plane,
    right: Readonly<Vector3>,
  ) {
    const middle = point.setFromMatrixPosition(toWorld).dot(right);
    let first = Number.POSITIVE_INFINITY;
    let last = Number.NEGATIVE_INFINITY;

    this.lowestMeters = Number.POSITIVE_INFINITY;

    for (let line = 0; line < LINES; line++) {
      const side = line < LINES_PER_SIDE ? 1 : -1;
      const step = line % LINES_PER_SIDE;
      const station = stationOf(step + 1);

      point
        .set(
          shape.leadingMeters[station] + shape.chordMeters[station],
          shape.midMeters[station],
          (-side *
            (stationSpan(shape, stationOf(step)) +
              stationSpan(shape, station))) /
            2,
        )
        .applyMatrix4(toWorld);

      const height = Math.max(sea.distanceToPoint(point), LEAST_HEIGHT_METERS);
      const offset = point.dot(right) - middle;

      this._heights[line] = height;
      this._offsets[line] = offset;
      this.lowestMeters = Math.min(this.lowestMeters, height);
      first = Math.min(first, offset);
      last = Math.max(last, offset);
    }

    const reach = REACH_HEIGHTS * this.lowestMeters;

    this.firstMeters = first - reach;
    this.laneMeters = (last - first + 2 * reach) / LANES;
  }
}

/** The station a line starts at, from the root to the tip. @hot */
const stationOf = (line: number): number =>
  Math.round((line * (SHAPE_STATIONS - 1)) / LINES_PER_SIDE);
