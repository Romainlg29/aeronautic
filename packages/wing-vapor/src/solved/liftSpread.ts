import type { LiftTable } from "../liftTable";

/**
 * What lifts, each spread out along the wing in its own way. `roll`,
 * `rollRate`, `slip` and `slipForAlpha` do the opposite on the left wing.
 */
export type LiftStrips = {
  /** The flow that holds to the wing, for each radian of angle of attack */
  alpha: ArrayLike<number>;

  /** The leading-edge flaps, the stick aft and the flaps, all the way */
  leadingEdge: ArrayLike<number>;
  pull: ArrayLike<number>;
  flaps: ArrayLike<number>;

  /** The stick all the way right */
  roll: ArrayLike<number>;

  /** For each radian that it turns right wing up a metre flown */
  rollRate: ArrayLike<number>;

  /**
   * For the sine of the sideslip, air from the right, and what it does besides
   * for each radian of angle of attack
   */
  slip: ArrayLike<number>;
  slipForAlpha: ArrayLike<number>;

  /** The share of what the leading edges' vortices lift, both wings together */
  vortex: ArrayLike<number>;
};

/**
 * Where the lift is along the wing, and what the controls add to it, from the
 * flow that `flight-capture` solved round the aircraft.
 */
export type LiftSpread = {
  /** Where each strip starts, and the last ends, metres out */
  edgesMeters: ArrayLike<number>;

  /**
   * What pushes each strip of the right wing up over the dynamic pressure, then
   * the rest of that side, a canard or a tailplane: for each Mach number
   */
  strips: LiftStrips;

  /**
   * How much there is of `strips.alpha`: every angle of a Mach number, then the
   * next's
   */
  attached: ArrayLike<number>;

  /** What the vortices lift, both wings together, in the same order */
  vortexSquareMeters: ArrayLike<number>;

  /** How much of the leading-edge flaps' is on at each angle of attack */
  leadingEdge: ArrayLike<number>;

  /** How much of a control's is left at each */
  controls: ArrayLike<number>;
};

/**
 * What an aircraft lifts and, if its file says, where: `capturedLift` in
 * `@aeronautic/flight-model` reads one. Without `spread`, how the lift is
 * spread and how much of it is the vortices' are estimated from the shape.
 */
export type SolvedLift = LiftTable & { spread?: LiftSpread | null };
