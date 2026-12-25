/** Finer than this, two are told apart by neither the eye nor the sort. */
const STEPS_PER_METER = 1000;

/** Farther than this none is told apart from the next. */
const FARTHEST_STEPS = 1e8;

/**
 * Lines instances up by their depth, the farthest first, allocating nothing
 * that grows.
 * @example
 * ```tsx
 * import { DepthSort } from "@aeronautic/core";
 *
 * const sort = new DepthSort(2);
 *
 * sort.begin();
 * sort.add(0, 5);
 * sort.add(1, 80);
 * sort.end();
 * console.log(sort.at(0)); // 1, the farther
 * ```
 * @internal
 */
export class DepthSort {
  /** How many were added */
  count = 0;

  protected readonly _capacity: number;
  protected readonly _keys: Float64Array;

  /** @param capacity The most there may be, and one over the highest index */
  constructor(capacity: number) {
    this._capacity = capacity;
    this._keys = new Float64Array(Math.max(capacity, 1));
  }

  /** @hot */
  begin() {
    this.count = 0;
  }

  /**
   * @param index Which one it is
   * @param depthMeters How far in front of the camera
   * @hot
   */
  add(index: number, depthMeters: number) {
    const steps = Math.min(
      Math.max(depthMeters, 0) * STEPS_PER_METER,
      FARTHEST_STEPS,
    );

    // Which one, behind how far it is: a plain sort of numbers lines them up
    this._keys[this.count++] =
      Math.floor(FARTHEST_STEPS - steps) * this._capacity + index;
  }

  /** Line them up. @hot */
  end() {
    if (this.count > 1) this._keys.subarray(0, this.count).sort();
  }

  /**
   * @param place Its place in the line, 0 the farthest
   * @returns Which one is there
   * @hot
   */
  at(place: number): number {
    return this._keys[place] % this._capacity;
  }
}
