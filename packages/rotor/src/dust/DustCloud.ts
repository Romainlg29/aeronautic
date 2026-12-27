import { Vector3 } from "three";

/** How long a puff is followed, seconds. */
export const PUFF_SECONDS = 14;

/**
 * The puffs the outwash has lifted, in arrays: where each is, how it is
 * blown about, and what it carries. Alive ones come first.
 * @internal
 */
export class DustCloud {
  readonly capacity: number;

  /** How many are in the air */
  count = 0;

  /** Three a puff: metres from `origin`, and metres per second */
  readonly positions: Float32Array;
  readonly gusts: Float32Array;

  readonly massKilograms: Float32Array;
  readonly sigmaMeters: Float32Array;
  readonly ageSeconds: Float32Array;

  /** 0 to 1, a puff's own */
  readonly seeds: Float32Array;

  /** Where in the world the positions are from, so they stay small */
  readonly origin = new Vector3();

  /** The share of a puff still owed from the last frame */
  owed = 0;

  constructor(capacity: number) {
    this.capacity = Math.max(Math.floor(capacity), 1);
    this.positions = new Float32Array(this.capacity * 3);
    this.gusts = new Float32Array(this.capacity * 3);
    this.massKilograms = new Float32Array(this.capacity);
    this.sigmaMeters = new Float32Array(this.capacity);
    this.ageSeconds = new Float32Array(this.capacity);
    this.seeds = new Float32Array(this.capacity);
  }

  /**
   * Take a puff out: the last one takes its place.
   * @param index Which
   * @hot
   */
  remove(index: number) {
    const last = --this.count;

    if (index === last) return;

    this.positions.copyWithin(index * 3, last * 3, last * 3 + 3);
    this.gusts.copyWithin(index * 3, last * 3, last * 3 + 3);
    this.massKilograms[index] = this.massKilograms[last];
    this.sigmaMeters[index] = this.sigmaMeters[last];
    this.ageSeconds[index] = this.ageSeconds[last];
    this.seeds[index] = this.seeds[last];
  }

  /** Take every puff out */
  clear() {
    this.count = 0;
    this.owed = 0;
  }
}
