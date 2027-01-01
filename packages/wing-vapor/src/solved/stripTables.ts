import { type AxisPlace, placeOnAxis } from "@aeronautic/core";
import type { LiftSpread, LiftStrips, SolvedLift } from "./liftSpread";

/**
 * A solved flow's tables, read at one Mach number and angle at a time. Strips
 * are held as lift for each metre out, with nothing at the tip after them.
 * @internal
 */
export class StripTables {
  /** Where each strip's middle is, and the tip, as shares of the semispan */
  readonly middles: Float64Array;

  /** How wide each strip is, metres, and nothing for the tip */
  readonly widths: Float64Array;

  protected readonly _lift: SolvedLift;
  protected readonly _spread: LiftSpread;
  protected readonly _strips = new Map<keyof LiftStrips, Float64Array>();
  protected readonly _mach: AxisPlace = { step: 0, share: 0 };
  protected readonly _angle: AxisPlace = { step: 0, share: 0 };

  constructor(lift: SolvedLift, spread: LiftSpread) {
    const edges = spread.edgesMeters;
    const strips = edges.length - 1;
    const tip = edges[strips];

    this._lift = lift;
    this._spread = spread;
    this.middles = new Float64Array(strips + 1).fill(1);
    this.widths = new Float64Array(strips + 1);

    for (let strip = 0; strip < strips; strip++) {
      this.middles[strip] = (edges[strip] + edges[strip + 1]) / 2 / tip;
      this.widths[strip] = edges[strip + 1] - edges[strip];
    }

    for (const kind of Object.keys(spread.strips) as (keyof LiftStrips)[]) {
      this._strips.set(kind, this.densities(spread.strips[kind]));
    }
  }

  /** Read at a Mach number and an angle of attack from now on. @hot */
  place(mach: number, angleOfAttackRadians: number) {
    placeOnAxis(this._lift.machs, mach, this._mach);
    placeOnAxis(
      this._lift.anglesOfAttackRadians,
      angleOfAttackRadians,
      this._angle,
    );
  }

  /** A number told for each angle. @hot */
  atAngle(values: ArrayLike<number>, from = 0): number {
    const { step, share } = this._angle;
    const low = values[from + step];

    return low + (values[from + step + 1] - low) * share;
  }

  /** A number told for every angle of each Mach number. @hot */
  atMoment(values: ArrayLike<number>): number {
    const { step, share } = this._mach;
    const angles = this._lift.anglesOfAttackRadians.length;
    const slow = this.atAngle(values, step * angles);

    return slow + (this.atAngle(values, (step + 1) * angles) - slow) * share;
  }

  /**
   * Add some of one kind of lift to each strip.
   * @param target The strips' lift for each metre out
   * @param kind Which kind
   * @param amount How much of it
   * @returns What the rest of that side lifts by it, square metres
   * @hot
   */
  add(target: Float64Array, kind: keyof LiftStrips, amount: number): number {
    if (amount === 0) return 0;

    const values = this._strips.get(kind)!;
    const entries = this.widths.length;
    const low = this._mach.step * entries;
    const high = low + entries;
    const fast = amount * this._mach.share;
    const slow = amount - fast;
    const rest = entries - 1;

    for (let strip = 0; strip < rest; strip++) {
      target[strip] += values[low + strip] * slow + values[high + strip] * fast;
    }

    return values[low + rest] * slow + values[high + rest] * fast;
  }

  /** The strips for each metre out; the rest of a side as it is */
  protected densities(values: ArrayLike<number>): Float64Array {
    const entries = this.widths.length;

    return Float64Array.from(
      values,
      (value, entry) => value / (this.widths[entry % entries] || 1),
    );
  }
}
