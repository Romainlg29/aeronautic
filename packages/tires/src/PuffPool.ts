import type { Vector3 } from "three";

/** The last share of the slots a puff fades over before it is overwritten */
const FADING_SHARE = 0.15;

/** What a puff is made of, as `PuffPool` keeps it. */
export const PUFF_KIND = { smoke: 0, mist: 1, drops: 2 } as const;

/**
 * A puff as a tire leaves it. One is kept and filled in for each, so none is
 * made.
 * @internal
 */
export type PuffBirth = {
  kind: number;
  bornSeconds: number;

  /** Which way it is thrown, unit length, and how fast */
  direction: Vector3;
  speedMetersPerSecond: number;

  /** How wide it starts, σ */
  sigmaMeters: number;

  /** How fast what it carries falls */
  fallMetersPerSecond: number;

  /** The light it stops, all of it together, as an area */
  sectionSquareMeters: number;
};

/**
 * The puffs in the air, in flat arrays, the oldest overwritten first. Where one
 * is now follows from how it started, so nothing is stepped.
 * @internal
 */
export class PuffPool {
  readonly capacity: number;

  /** How many slots have ever been used: the ones worth looking at */
  used = 0;

  /** Doubles, metres in the world: on a globe floats are half a metre apart */
  readonly origins: Float64Array;
  readonly bornSeconds: Float64Array;
  readonly directions: Float32Array;
  readonly speeds: Float32Array;
  readonly sigmas: Float32Array;
  readonly falls: Float32Array;

  /** Zero for one that is gone */
  readonly sections: Float32Array;
  readonly kinds: Uint8Array;

  /** Where each is in the cloud it is an eddy of, in the cloud's σ, -1 to 1 */
  readonly strays: Float32Array;

  protected _next = 0;

  constructor(capacity: number) {
    this.capacity = Math.max(Math.floor(capacity), 1);
    this.origins = new Float64Array(this.capacity * 3);
    this.bornSeconds = new Float64Array(this.capacity);
    this.directions = new Float32Array(this.capacity * 3);
    this.speeds = new Float32Array(this.capacity);
    this.sigmas = new Float32Array(this.capacity);
    this.falls = new Float32Array(this.capacity);
    this.sections = new Float32Array(this.capacity);
    this.kinds = new Uint8Array(this.capacity);
    this.strays = new Float32Array(this.capacity * 3);
  }

  /**
   * Leave a puff on the ground.
   * @param birth How it starts
   * @param x Where, in the world
   * @param y Where
   * @param z Where
   * @hot
   */
  add(birth: PuffBirth, x: number, y: number, z: number) {
    const puff = this._next;

    this._next = (puff + 1) % this.capacity;
    this.used = Math.max(this.used, puff + 1);
    this.origins[puff * 3] = x;
    this.origins[puff * 3 + 1] = y;
    this.origins[puff * 3 + 2] = z;
    this.bornSeconds[puff] = birth.bornSeconds;
    this.directions[puff * 3] = birth.direction.x;
    this.directions[puff * 3 + 1] = birth.direction.y;
    this.directions[puff * 3 + 2] = birth.direction.z;
    this.speeds[puff] = birth.speedMetersPerSecond;
    this.sigmas[puff] = birth.sigmaMeters;
    this.falls[puff] = birth.fallMetersPerSecond;
    this.sections[puff] = birth.sectionSquareMeters;
    this.kinds[puff] = birth.kind;

    for (let axis = 0; axis < 3; axis++) {
      this.strays[puff * 3 + axis] = Math.random() + Math.random() - 1;
    }
  }

  /**
   * How much of a puff is still shown, so that the oldest fade out rather than
   * vanish as new ones take their slots.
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
    this.sections.fill(0);
    this.used = 0;
    this._next = 0;
  }
}
