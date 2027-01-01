import { edgeExtent, edgePath } from "../field/edgeVortices";
import { clamped } from "../math";
import type { VaporFlight } from "../types";
import { MAX_BIAS } from "../vaporConstants";
import type { CarriedLift, EdgePath } from "../vaporTypes";
import { SHAPE_STATIONS, stationSpan, type WingShape } from "@aeronautic/core";
import type { LiftSpread, SolvedLift } from "./liftSpread";
import { StripTables } from "./stripTables";

// Where the lift is, from the flow solved round the aircraft
// See docs/design/wing-vapor.md, "Where the lift is, solved"

const TIP = SHAPE_STATIONS - 1;

/** Below this much lift for each metre out, a wing makes no sheet, metres */
const LEAST_SCALE_METERS = 0.05;

/**
 * How strong a stretch of an edge's vortex may be over a cone's, whose depth
 * the whole edge has: AGARD-B's is as deep near its apex as further aft
 */
const MOST_GROWTH = 1;

/**
 * One aircraft's lift along its span, worked out again as it flies: how the
 * sheet over the wing is loaded, how its vortices grow along the leading edge,
 * and what each station carries into the wake. A frame allocates nothing.
 * @internal
 */
export class SolvedLoading {
  /** The wing it is worked out for, with a loading of its own */
  readonly shape: WingShape;
  readonly path: EdgePath;
  readonly carried: CarriedLift = {
    positive: new Float32Array(SHAPE_STATIONS),
    negative: new Float32Array(SHAPE_STATIONS),
  };

  /** Counts the changes, for what is written from it */
  version = 0;

  /** Both wings and the rest together, over the dynamic pressure */
  liftSquareMeters = 0;
  vortexSquareMeters = 0;

  /** What a canard or a tailplane has of it */
  restSquareMeters = 0;

  /** What `shape.loading` is over: a mean lift for each metre out */
  scaleMeters = LEAST_SCALE_METERS;

  /** The most that any station carries for each metre out, the two wings' mean */
  peakMeters = 0;

  /** How much more of that the +z wing has, as a share of it */
  sideBias = 0;

  protected readonly _lift: SolvedLift;
  protected readonly _spread: LiftSpread;
  protected readonly _tables: StripTables;

  /** Lift for each metre out: what both wings do, what they oppose, vortices */
  protected readonly _even: Float64Array;
  protected readonly _odd: Float64Array;
  protected readonly _vortex: Float64Array;

  /** Which strip each station is past the middle of, and how far */
  protected readonly _strip = new Uint16Array(SHAPE_STATIONS);
  protected readonly _share = new Float64Array(SHAPE_STATIONS);

  /** What it was last worked out for */
  protected readonly _last = new Float64Array(8).fill(Number.NaN);
  protected _isLast = false;
  protected _rest = 0;

  constructor(lift: SolvedLift, spread: LiftSpread, wing: WingShape) {
    const { apexMeters, lengthMeters } = edgeExtent(wing);

    this._lift = lift;
    this._spread = spread;
    this._tables = new StripTables(lift, spread);
    this.shape = {
      ...wing,
      loading: new Float32Array(SHAPE_STATIONS),
      asymmetry: new Float32Array(SHAPE_STATIONS),
    };
    this.path = edgePath(wing, apexMeters, lengthMeters);

    const { middles } = this._tables;

    this._even = new Float64Array(middles.length);
    this._odd = new Float64Array(middles.length);
    this._vortex = new Float64Array(middles.length);

    for (let station = 0; station < SHAPE_STATIONS; station++) {
      const out = station / TIP;
      const next = middles.findIndex((middle) => middle >= out);
      const strip = Math.max(next - 1, 0);

      this._strip[station] = strip;
      this._share[station] = clamped(
        (out - middles[strip]) / (middles[strip + 1] - middles[strip]),
        0,
        1,
      );
    }
  }

  /**
   * Work it out for a moment of flight, if it is another than the last.
   * @param flight How it flies
   * @param mach Its Mach number
   * @hot
   */
  follow(flight: VaporFlight, mach: number) {
    if (this.isLast(flight, mach)) return;

    this.version++;
    this.solve(flight, mach);
    this.carry();
    this.load();
    this.growEdge();
  }

  /** @hot */
  protected isLast(flight: VaporFlight, mach: number): boolean {
    this._isLast = true;
    this.keep(0, mach);
    this.keep(1, flight.angleOfAttackRadians);
    this.keep(2, flight.airspeedMetersPerSecond);
    this.keep(3, flight.sideslipRadians);
    this.keep(4, flight.rollRateRadiansPerSecond);
    this.keep(5, flight.pitch);
    this.keep(6, flight.roll);
    this.keep(7, flight.flaps);

    return this._isLast;
  }

  /** Note one number of the moment, and whether it changed. @hot */
  protected keep(index: number, value = 0) {
    if (this._last[index] !== value) this._isLast = false;

    this._last[index] = value;
  }

  /** Add up all that lifts each strip. @hot */
  protected solve(flight: VaporFlight, mach: number) {
    const { _spread: spread, _tables: tables } = this;
    const { _even: even, _odd: odd, _vortex: vortex } = this;

    tables.place(mach, flight.angleOfAttackRadians);

    const attached = tables.atMoment(spread.attached);
    const controls = tables.atAngle(spread.controls);
    const speed = Math.max(flight.airspeedMetersPerSecond, 1);

    // The vapour's signs are +z's, the left: the tables' are the right wing's
    const slip = -Math.sin(flight.sideslipRadians ?? 0);
    const wingUp = (flight.rollRateRadiansPerSecond ?? 0) / speed;

    even.fill(0);
    odd.fill(0);
    vortex.fill(0);
    this.liftSquareMeters = tables.atMoment(this._lift.liftSquareMeters);
    this.vortexSquareMeters = tables.atMoment(spread.vortexSquareMeters);

    this._rest =
      tables.add(even, "alpha", attached) +
      tables.add(even, "leadingEdge", tables.atAngle(spread.leadingEdge)) +
      tables.add(even, "pull", controls * (flight.pitch ?? 0)) +
      tables.add(even, "flaps", controls * (flight.flaps ?? 0)) +
      tables.add(vortex, "vortex", this.vortexSquareMeters);
    tables.add(odd, "roll", controls * (flight.roll ?? 0));
    tables.add(odd, "rollRate", controls * wingUp);
    tables.add(odd, "slip", controls * slip);
    tables.add(odd, "slipForAlpha", attached * slip);
  }

  /**
   * What each station leaves in the wake, the rest of the lift with it, and
   * what each wing sheds of it: all that is bound where it carries the most.
   * @hot
   */
  protected carry() {
    const { positive, negative } = this.carried;
    const wing = this.wingLift();
    let left = 0;
    let right = 0;

    this.restSquareMeters = 2 * this._rest;
    this.liftSquareMeters = wing + this.restSquareMeters;

    const whole = clamped(this.liftSquareMeters / wing || 1, 0, 2);

    for (let station = 0; station < SHAPE_STATIONS; station++) {
      const even =
        this.read(this._even, station) + this.read(this._vortex, station);
      const odd = this.read(this._odd, station);

      positive[station] = (even - odd) * whole;
      negative[station] = (even + odd) * whole;
      left = Math.max(left, Math.abs(even - odd));
      right = Math.max(right, Math.abs(even + odd));
    }

    this.peakMeters = (left + right) / 2;
    this.sideBias = clamped(
      (left - right) / (left + right) || 0,
      -MAX_BIAS,
      MAX_BIAS,
    );
  }

  /** What both wings lift, square metres. @hot */
  protected wingLift(): number {
    const { widths } = this._tables;
    let lift = 0;

    for (let strip = 0; strip < widths.length; strip++) {
      lift += (this._even[strip] + this._vortex[strip]) * widths[strip];
    }

    return 2 * lift;
  }

  /** How the sheet over the wing is loaded. @hot */
  protected load() {
    const { loading } = this.shape;
    const asymmetry = this.shape.asymmetry!;
    let mean = 0;

    for (let station = 0; station < SHAPE_STATIONS; station++) {
      const lift = Math.max(this.read(this._even, station), 0);

      loading[station] = lift;
      mean += station === 0 || station === TIP ? lift / 2 : lift;
    }

    this.scaleMeters = Math.max(mean / TIP, LEAST_SCALE_METERS);

    for (let station = 0; station < SHAPE_STATIONS; station++) {
      loading[station] /= this.scaleMeters;

      // What the bias of the whole wing does not say of this station
      asymmetry[station] =
        -this.read(this._odd, station) / this.scaleMeters -
        this.sideBias * loading[station];
    }
  }

  /**
   * How the vortices grow along the leading edge. The lift gathered so far
   * says how strong they are, as they lift by how far apart they are too.
   * @hot
   */
  protected growEdge() {
    const { growth, reachMeters, spanMeters } = this.path;
    const { rootSpanMeters, semispanMeters } = this.shape;
    const stepMeters = stationSpan(this.shape, 1);
    const total = this.gathered();
    let gathered = 0;
    let station = 0;

    for (let index = 1; index < SHAPE_STATIONS; index++) {
      const out = Math.min(rootSpanMeters + reachMeters[index], semispanMeters);

      while (station < TIP && (station + 0.5) * stepMeters < out) {
        gathered += this.read(this._vortex, station) * stepMeters;
        station++;
      }

      // Part of the way over the next station's stretch
      const over = out - Math.max(station - 0.5, 0) * stepMeters;
      const here = gathered + this.read(this._vortex, station) * over;

      growth[index] =
        total > 0
          ? clamped(
              ((here / total) * spanMeters[TIP] * reachMeters[TIP]) /
                (spanMeters[index] * reachMeters[index] || 1),
              0,
              MOST_GROWTH,
            )
          : 1;
    }

    growth[0] = growth[1];
  }

  /** What the vortices lift over all the stations' stretches, one wing. @hot */
  protected gathered(): number {
    const stepMeters = stationSpan(this.shape, 1);
    let total = 0;

    for (let station = 0; station < SHAPE_STATIONS; station++) {
      const width = station === 0 || station === TIP ? 0.5 : 1;

      total += this.read(this._vortex, station) * width * stepMeters;
    }

    return total;
  }

  /** The strips' lift at a station. @hot */
  protected read(strips: Float64Array, station: number): number {
    const strip = this._strip[station];
    const low = strips[strip];

    return low + (strips[strip + 1] - low) * this._share[station];
  }
}

/**
 * A wing's lift along its span, where the flow round it was solved.
 * @param lift What it lifts
 * @param wing The wing
 * @returns It, or null if the lift does not say where it is
 * @internal
 */
export const solvedLoading = (
  lift: SolvedLift | null | undefined,
  wing: WingShape,
): SolvedLoading | null =>
  lift?.spread ? new SolvedLoading(lift, lift.spread, wing) : null;
