import { placeOn, readLift, type LiftTable } from "../liftTable";
import { degreesToRadians } from "../units";

/** Its slope is taken this far either side, so it has no steps in it. */
const EITHER_SIDE_RADIANS = degreesToRadians(2);

/** The most a table lifts at each of its Mach numbers, m². */
const highestLifts = ({
  machs,
  anglesOfAttackRadians: { length: angles },
  liftSquareMeters,
}: LiftTable): Float64Array => {
  const highest = new Float64Array(machs.length);

  for (let entry = 0; entry < machs.length * angles; entry++) {
    const mach = Math.floor(entry / angles);

    highest[mach] = Math.max(highest[mach], liftSquareMeters[entry]);
  }

  return highest;
};

/**
 * A captured wing, as the air shakes it.
 * @internal
 */
export class ShakenWing {
  readonly table: LiftTable;

  protected readonly _highest: Float64Array;

  constructor(table: LiftTable) {
    this.table = table;
    this._highest = highestLifts(table);
  }

  /**
   * What a radian more would lift: less near the stall, and past it less than
   * nothing.
   * @param angleOfAttackRadians The angle it flies at
   * @param mach The Mach number
   * @returns Over the dynamic pressure, m² a radian
   * @hot
   */
  slopeAt(angleOfAttackRadians: number, mach: number): number {
    const { table } = this;
    const more = angleOfAttackRadians + EITHER_SIDE_RADIANS;
    const less = angleOfAttackRadians - EITHER_SIDE_RADIANS;

    return (
      (readLift(table, more, mach) - readLift(table, less, mach)) /
      (2 * EITHER_SIDE_RADIANS)
    );
  }

  /**
   * The most it lifts.
   * @param mach The Mach number
   * @returns Over the dynamic pressure, m²
   * @hot
   */
  highestAt(mach: number): number {
    const highest = this._highest;
    const place = placeOn(this.table.machs, mach);
    const slow = Math.floor(place);
    const fast = Math.min(slow + 1, highest.length - 1);

    return highest[slow] + (highest[fast] - highest[slow]) * (place - slow);
  }
}
