import { Object3D, Vector3 } from "three";
import type { Muzzle } from "./gunfireOptions";

/**
 * A tracer in the air. Kept in a pool, and written again for another
 * @internal
 */
export type Tracer = {
  /** Where it left, metres from the group's origin less the air's drift */
  readonly from: Vector3;

  /** Its velocity through the air as it left, world axes, m/s */
  readonly velocity: Vector3;

  /** When it left, on the guns' clock, seconds */
  bornSeconds: number;
};

/**
 * A length of smoke in the air, each end as old as when it was left
 * @internal
 */
export type SmokeLength = {
  readonly from: Vector3;
  readonly to: Vector3;
  fromSeconds: number;
  toSeconds: number;

  /** The light it stops, as an area, m² */
  squareMeters: number;
};

/**
 * One muzzle as it fires
 * @internal
 */
export type FiringMuzzle = {
  readonly muzzle: Muzzle;

  /** Where it is, metres from the group's origin, and its aim, world axes */
  readonly position: Vector3;
  readonly aim: Vector3;

  /** When its next round leaves, on the guns' clock, seconds */
  nextSeconds: number;

  /** Rounds it has still to fire of the burst: Infinity on the trigger */
  rounds: number;

  /** Rounds fired since it was made: which are tracers, and each flash */
  fired: number;

  /** When its last flash goes out */
  flashEndSeconds: number;

  /** How much of this frame its flash was lit, 0 to 1 */
  flashShare: number;

  /** The smoke it is leaving now */
  smoke: SmokeLength | null;
};

/** @internal */
export const createTracer = (): Tracer => ({
  from: new Vector3(),
  velocity: new Vector3(),
  bornSeconds: 0,
});

/** @internal */
export const createSmokeLength = (): SmokeLength => ({
  from: new Vector3(),
  to: new Vector3(),
  fromSeconds: 0,
  toSeconds: 0,
  squareMeters: 0,
});

/** @internal */
export const createFiringMuzzle = (muzzle: Muzzle): FiringMuzzle => ({
  muzzle,
  position: new Vector3(),
  aim: new Vector3(0, 0, -1),
  nextSeconds: 0,
  rounds: 0,
  fired: 0,
  flashEndSeconds: 0,
  flashShare: 0,
  smoke: null,
});

/** @internal */
export const isNode = (at: Muzzle["at"]): at is Object3D =>
  at instanceof Object3D;

/**
 * The first things in use, and the rest to use again: so firing makes
 * nothing for the garbage collector once the pool is warm.
 * @internal
 */
export class Pool<Item> {
  /** In use up to `count`, oldest first */
  readonly items: Item[] = [];
  count = 0;

  protected readonly create: () => Item;

  constructor(create: () => Item) {
    this.create = create;
  }

  /**
   * Take one, the oldest if there are `most` already.
   * @param most The most in use
   * @returns One to write over
   */
  take(most: number): Item {
    if (this.count >= Math.max(most, 1)) this.release(0);
    if (this.count === this.items.length) this.items.push(this.create());

    return this.items[this.count++];
  }

  /**
   * Give one back, the others keeping their order.
   * @param index Which
   */
  release(index: number) {
    const [item] = this.items.splice(index, 1);

    this.items.push(item);
    this.count--;
  }
}
