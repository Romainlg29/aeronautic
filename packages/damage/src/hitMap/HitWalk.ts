import type { HitMapContents } from "./hitMapTypes";

// A walk along a line, brick by brick, and cell by cell in those that have any.
// crates/hit-map/src/trace.rs is the same, bit for bit

/** Cells along a brick's side. */
const BRICK_CELLS = 4;

/** Slower than this along an axis, in cells over the way, is not moving. */
const STILL = 1e-9;

/** How many bits of a word are set. @hot */
const countBits = (word: number) => {
  const pairs = word - ((word >>> 1) & 0x55_55_55_55);
  const fours = (pairs & 0x33_33_33_33) + ((pairs >>> 2) & 0x33_33_33_33);

  return (
    Math.imul((fours + (fours >>> 4)) & 0x0f_0f_0f_0f, 0x01_01_01_01) >>> 24
  );
};

/** @hot */
const cut = (value: number, least: number, greatest: number) =>
  Math.min(Math.max(value | 0, least), greatest);

/** The axis of the least of three times. @hot */
const firstOf = (times: Float64Array) => {
  if (times[0] <= times[1] && times[0] <= times[2]) return 0;

  return times[1] <= times[2] ? 1 : 2;
};

/** One axis of the way after another. */
const createAxes = () => new Float64Array(3);

/**
 * A straight way through a hit map. One is kept and used again, so a lookup
 * allocates nothing.
 * @internal
 */
export class HitWalk {
  /** What the last walk found: a part, and how far along the way from 0 to 1 */
  part = -1;
  fraction = 0;

  /**
   * The way's ends, in the model's own frame. Arrays, as V8 boxes the numbers
   * written to an object or handed to a function
   */
  readonly starts = createAxes();
  readonly ends = createAxes();

  /** Parts to go through: 1 at the number of each */
  readonly through = new Uint8Array(256);

  protected readonly map: HitMapContents;

  /** The way, in cells from the grid's least corner */
  protected readonly from = createAxes();
  protected readonly along = createAxes();
  protected readonly inverse = createAxes();

  /** Which way it goes on each axis: -1, 0 or 1 */
  protected readonly step = new Int32Array(3);

  /** The part of the way inside the grid */
  protected enter = 0;
  protected leave = 1;

  protected readonly brick = new Int32Array(3);
  protected readonly brickLeaves = createAxes();
  protected readonly cell = new Int32Array(3);
  protected readonly cellLeaves = createAxes();

  constructor(map: HitMapContents) {
    this.map = map;
  }

  /**
   * Follow the way from `starts` to `ends` to the first part on it that
   * is not one to go `through`.
   * @param state The aircraft's state
   * @returns Whether there is one: `part` and `fraction` are then its own
   * @hot
   */
  walk(state: number) {
    this.enter = 0;
    this.leave = 1;

    const isInside =
      this.start(0) &&
      this.start(1) &&
      this.start(2) &&
      this.enter <= this.leave;

    return isInside && this.walkBricks(state);
  }

  /**
   * Turn one axis of the way into cells, and say whether it can be in the grid.
   * @hot
   */
  protected start(axis: number) {
    const from = this.starts[axis];
    const to = this.ends[axis];

    if (!Number.isFinite(from) || !Number.isFinite(to)) return false;

    const { cellMeters, least, size } = this.map;
    const start = (from - least[axis]) / cellMeters;
    const along = (to - from) / cellMeters;
    const inverse = 1 / along;
    const end = size[axis] * BRICK_CELLS;

    this.from[axis] = start;
    this.along[axis] = along;
    this.inverse[axis] = inverse;
    if (Math.abs(along) <= STILL) {
      this.step[axis] = 0;

      return start >= 0 && start < end;
    }

    const first = -start * inverse;
    const last = (end - start) * inverse;

    this.step[axis] = along > 0 ? 1 : -1;
    this.enter = Math.max(this.enter, Math.min(first, last));
    this.leave = Math.min(this.leave, Math.max(first, last));

    return true;
  }

  /** @hot */
  protected walkBricks(state: number) {
    const { brick, brickLeaves, step } = this;
    const { bricks, grids, size } = this.map;
    let time = this.enter;

    for (let axis = 0; axis < 3; axis++) {
      const place = this.placeAt(axis, time) / BRICK_CELLS;

      brick[axis] = cut(place, 0, size[axis] - 1);
      brickLeaves[axis] = this.leavesAt(axis, brick[axis], BRICK_CELLS);
    }

    for (;;) {
      const row = (state * size[2] + brick[2]) * size[1] + brick[1];
      const number = grids[row * size[0] + brick[0]];

      if (number > 0 && this.walkCells(bricks, number * 3 - 3, time)) {
        return true;
      }

      const axis = firstOf(brickLeaves);
      const next = brick[axis] + step[axis];

      time = brickLeaves[axis];
      if (time > this.leave || next < 0 || next >= size[axis]) return false;

      brick[axis] = next;
      brickLeaves[axis] = this.leavesAt(axis, next, BRICK_CELLS);
    }
  }

  /** The same through one brick, whose words start at `at`. @hot */
  protected walkCells(bricks: Uint32Array, at: number, entered: number) {
    const { brick, cell, cellLeaves, step, through } = this;
    let time = entered;

    for (let axis = 0; axis < 3; axis++) {
      const least = brick[axis] * BRICK_CELLS;

      cell[axis] = cut(
        this.placeAt(axis, time),
        least,
        least + BRICK_CELLS - 1,
      );
      cellLeaves[axis] = this.leavesAt(axis, cell[axis], 1);
    }

    for (;;) {
      const part = this.partAt(bricks, at);

      if (part >= 0 && through[part] === 0) {
        this.part = part;
        this.fraction = time;

        return true;
      }

      const axis = firstOf(cellLeaves);
      const next = cell[axis] + step[axis];

      time = cellLeaves[axis];
      if (time > 1 || next >> 2 !== brick[axis]) return false;

      cell[axis] = next;
      cellLeaves[axis] = this.leavesAt(axis, next, 1);
    }
  }

  /** The part in the cell it is in, or -1. @hot */
  protected partAt(bricks: Uint32Array, at: number) {
    const { cell } = this;
    const z = cell[2];
    const isLate = (z & 2) >> 1;
    const bit = 1 << (((z & 1) << 4) | ((cell[1] & 3) << 2) | (cell[0] & 3));
    const word = bricks[at + isLate];

    if ((word & bit) === 0) return -1;

    const before = isLate * countBits(bricks[at]) + countBits(word & (bit - 1));

    return this.map.cells[bricks[at + 2] + before];
  }

  /** @hot */
  protected placeAt(axis: number, time: number) {
    return this.from[axis] + this.along[axis] * time;
  }

  /** When it leaves a box `side` cells wide along an axis. @hot */
  protected leavesAt(axis: number, box: number, side: number) {
    const step = this.step[axis];

    if (step === 0) return Infinity;

    const edge = (step > 0 ? box + 1 : box) * side;

    return (edge - this.from[axis]) * this.inverse[axis];
  }
}
