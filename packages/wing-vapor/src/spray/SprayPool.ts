/** The last share of the slots a puff fades over before it is overwritten */
const FADING_SHARE = 0.2;

/** Numbers a puff keeps: see `SPRAY` */
const STRIDE = 12;

/** Where each of a puff's numbers is. @internal */
export const SPRAY = {
  /** Where it left the water, in the world, less how far the wind had gone */
  x: 0,
  y: 1,
  z: 2,
  bornSeconds: 3,
  massKilograms: 4,
  sigmaMeters: 5,

  /** How fast it left: to the right of the path, and up */
  acrossMetersPerSecond: 6,
  riseMetersPerSecond: 7,

  /** The path's right along the water, unit length */
  rightX: 8,
  rightY: 9,
  rightZ: 10,

  /** 0 to 1, a puff's own */
  seed: 11,
} as const;

/**
 * The spray in the air, the oldest overwritten first. Doubles: on a globe the
 * world's floats are half a metre apart.
 * @internal
 */
export class SprayPool {
  readonly capacity: number;
  readonly numbers: Float64Array;

  /** How many slots have ever been used */
  used = 0;

  protected _next = 0;

  constructor(capacity: number) {
    this.capacity = Math.max(Math.floor(capacity), 1);
    this.numbers = new Float64Array(this.capacity * STRIDE);
  }

  /**
   * Take the next slot, for a new puff to be written in.
   * @returns Where its numbers start
   * @hot
   */
  take(): number {
    const puff = this._next;

    this._next = (puff + 1) % this.capacity;
    this.used = Math.max(this.used, puff + 1);

    return puff * STRIDE;
  }

  /** Where a puff's numbers start. @hot */
  at(puff: number): number {
    return puff * STRIDE;
  }

  /**
   * How much of a puff still shows, so the oldest fade before they go.
   * @param puff Which one
   * @returns 0 to 1
   * @hot
   */
  shown(puff: number): number {
    if (this.used < this.capacity) return 1;

    const left = (puff - this._next + this.capacity) % this.capacity;

    return Math.min(left / (FADING_SHARE * this.capacity), 1);
  }

  /** Take every puff out of the air. */
  clear() {
    this.numbers.fill(0);
    this.used = 0;
    this._next = 0;
  }
}
