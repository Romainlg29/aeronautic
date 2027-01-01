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

  /**
   * What it weighs besides the aircraft, and where: 0 if `--states` did not
   * say. Write it here to have it weigh something else
   */
  massKilograms: number;
  massAtMeters: Vec3;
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
 * each Mach number: the drag, and that times how far right and up it is.
 * `massAt` is the mass times where it is, and `inertia` what turning it takes
 * @internal
 */
export const LOAD = {
  side: 0,
  sideUp: 1,
  sideAft: 2,
  up: 3,
  upRight: 4,
  upAft: 5,
  mass: 6,
  massAt: 7,
  inertia: 10,
  drag: 13,
} as const;

/** @internal */
export const DRAG_STRIDE = 3;

/**
 * Add what an addition weighs.
 * @param loads The sums
 * @param addition The addition
 * @param amount How much of it there is
 * @param centre Where the aircraft's mass is, from where it was captured
 */
const addMass = (
  loads: Float64Array,
  { massKilograms, massAtMeters }: CapturedAddition,
  amount: number,
  centre: Vec3,
) => {
  const mass = massKilograms * amount;
  const at = massAtMeters.map((place, axis) => place - centre[axis]);

  loads[LOAD.mass] += mass;

  for (let axis = 0; axis < 3; axis++) {
    const one = at[(axis + 1) % 3];
    const two = at[(axis + 2) % 3];

    loads[LOAD.massAt + axis] += mass * at[axis];
    loads[LOAD.inertia + axis] += mass * (one * one + two * two);
  }
};

/**
 * Add up the loads of what is carried.
 * @param additions Each, and how much of it there is
 * @param centre Where the aircraft's mass is, from where it was captured
 * @returns The sums, laid out as `LOAD` says
 * @internal
 */
export const sumLoads = (
  additions: readonly (readonly [CapturedAddition, number])[],
  centre: Vec3 = [0, 0, 0],
): Float64Array => {
  const machs = additions[0]?.[0].dragSquareMeters.length ?? 0;
  const loads = new Float64Array(LOAD.drag + machs * DRAG_STRIDE);

  for (const [addition, amount] of additions) {
    const [dragRight, dragUp] = addition.dragAtMeters;
    const [, sideUp, sideAft] = addition.sideAtMeters;
    const [upRight, , upAft] = addition.upAtMeters;
    const side = addition.sideSquareMeters * amount;
    const up = addition.upSquareMeters * amount;

    addMass(loads, addition, amount, centre);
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
