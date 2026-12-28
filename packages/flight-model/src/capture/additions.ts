import type { Vec3 } from "../types";

// What an aircraft may have on or open besides its own shape, as `Addition`
// and `Carried` in crates/flight-data have it

/**
 * Something that was captured on an aircraft besides its own shape: a store,
 * a pylon, an open bay. Places are right, up and aft of the centre of mass
 * that it was captured with, metres.
 */
export type CapturedAddition = {
  name: string;

  /** Its drag at each Mach number of the tables, over the dynamic pressure */
  dragSquareMeters: Float32Array;
  dragAtMeters: Vec3;

  /** How it is pushed left, for the sine of the sideslip, and where */
  sideSquareMeters: number;
  sideAtMeters: Vec3;

  /** How it is pushed up, for the sine of the angle of attack, and where */
  upSquareMeters: number;
  upAtMeters: Vec3;
};

/**
 * What an aircraft carries: the names it was captured with, and how much of
 * each there is, 0 to 1, as a bay that is half open.
 */
export type Carried = Readonly<Record<string, number>>;

/** The gear is one too, but the controls say how far down it is */
export const GEAR = "gear";

/**
 * Loads added up, by offset. From `drag` on there are `DRAG_STRIDE` numbers for
 * each Mach number: the drag, and that times how far right and up it is
 * @internal
 */
export const LOAD = {
  side: 0,
  sideUp: 1,
  sideAft: 2,
  up: 3,
  upRight: 4,
  upAft: 5,
  drag: 6,
} as const;

/** @internal */
export const DRAG_STRIDE = 3;

/**
 * Add up the loads of what is carried.
 * @param additions Each, and how much of it there is
 * @returns The sums, laid out as `LOAD` says
 * @internal
 */
export const sumLoads = (
  additions: readonly (readonly [CapturedAddition, number])[],
): Float64Array => {
  const machs = additions[0]?.[0].dragSquareMeters.length ?? 0;
  const loads = new Float64Array(LOAD.drag + machs * DRAG_STRIDE);

  for (const [addition, amount] of additions) {
    const [dragRight, dragUp] = addition.dragAtMeters;
    const [, sideUp, sideAft] = addition.sideAtMeters;
    const [upRight, , upAft] = addition.upAtMeters;
    const side = addition.sideSquareMeters * amount;
    const up = addition.upSquareMeters * amount;

    loads[LOAD.side] += side;
    loads[LOAD.sideUp] += side * sideUp;
    loads[LOAD.sideAft] += side * sideAft;
    loads[LOAD.up] += up;
    loads[LOAD.upRight] += up * upRight;
    loads[LOAD.upAft] += up * upAft;

    for (let mach = 0; mach < machs; mach++) {
      const at = LOAD.drag + mach * DRAG_STRIDE;
      const drag = addition.dragSquareMeters[mach] * amount;

      loads[at] += drag;
      loads[at + 1] += drag * dragRight;
      loads[at + 2] += drag * dragUp;
    }
  }

  return loads;
};
