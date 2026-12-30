import type { Vector3Like } from "three";
import type { HitMapContents } from "./hitMapTypes";

// The sides of a cube around a burst, and what of each has the grid behind it.
// crates/hit-map/src/burst.rs is the same, bit for bit

/** @hot */
const share = (at: number, distance: number) =>
  Math.min(Math.max(at / distance, -1), 1);

/** One side of the cube, 2 wide. */
export type BurstSide = {
  axis: number;
  sign: number;

  /** How far the grid goes that way, or 0 where it is not */
  farthest: number;

  /** What of the side has the grid behind it, along the next two axes */
  leastU: number;
  leastV: number;
  sizeU: number;
  sizeV: number;
  area: number;
};

const createSide = (_unused: unknown, index: number): BurstSide => ({
  axis: index >> 1,
  sign: index % 2 === 0 ? 1 : -1,
  farthest: 0,
  leastU: 0,
  leastV: 0,
  sizeU: 0,
  sizeV: 0,
  area: 0,
});

/** @internal */
export class BurstSides {
  readonly sides = Array.from({ length: 6 }, createSide);

  /** All of the sides' */
  area = 0;

  protected readonly map: HitMapContents;
  protected readonly least = new Float64Array(3);
  protected readonly greatest = new Float64Array(3);

  constructor(map: HitMapContents) {
    this.map = map;
  }

  /** Move the cube to a burst, in the model's own frame. @hot */
  place(at: Vector3Like) {
    this.setAxis(0, at.x);
    this.setAxis(1, at.y);
    this.setAxis(2, at.z);
    this.area = 0;
    for (const side of this.sides) {
      this.setSide(side);
      this.area += side.area;
    }
  }

  /** @hot */
  protected setAxis(axis: number, at: number) {
    const { cellMeters, least, size } = this.map;

    this.least[axis] = least[axis] - at;
    this.greatest[axis] = least[axis] + size[axis] * (4 * cellMeters) - at;
  }

  /** @hot */
  protected setSide(side: BurstSide) {
    const { least, greatest } = this;
    const { axis, sign } = side;
    const farthest = sign > 0 ? greatest[axis] : -least[axis];

    side.area = 0;
    if (!(farthest > 0)) return;

    const near = sign > 0 ? least[axis] : -greatest[axis];
    const nearest = Math.max(near, farthest * 1e-9);
    const across = (axis + 1) % 3;
    const up = (axis + 2) % 3;

    side.farthest = farthest;
    side.leastU = share(least[across], least[across] < 0 ? nearest : farthest);
    side.leastV = share(least[up], least[up] < 0 ? nearest : farthest);
    side.sizeU =
      share(greatest[across], greatest[across] > 0 ? nearest : farthest) -
      side.leastU;
    side.sizeV =
      share(greatest[up], greatest[up] > 0 ? nearest : farthest) - side.leastV;
    side.area = side.sizeU * side.sizeV;
  }
}
