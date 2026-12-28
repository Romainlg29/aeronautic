// What a propeller or a rotor is, and what its blades push with
// See docs/design/propellers-and-rotors.md

/**
 * A propeller's or a rotor's blades, by the names `@aeronautic/rotor` uses.
 * @internal
 */
export type BladeShape = {
  /** From the hub to a blade's tip, metres */
  radiusMeters: number;

  /** How many blades */
  blades: number;

  /** How wide a blade is, metres */
  chordMeters: number;

  /** Where the blades start, from the hub's middle, metres */
  rootMeters: number;

  /** How much less a blade's tip is pitched than its root, radians */
  twistRadians: number;

  /**
   * How far under its chord a section stops lifting, radians: its camber.
   * About 0.07 for a propeller's, none for a symmetric section
   */
  zeroLiftRadians: number;
};

/**
 * What blades push with, and what turning them takes.
 * @internal
 */
export type BladeLoads = {
  /** Along the axis, newtons. Below zero it brakes */
  thrustNewtons: number;

  /** What the shaft has to give, newton metres. Below zero the air turns it */
  torqueNewtonMeters: number;
};

/**
 * The air blades turn in.
 * @internal
 */
export type BladeAir = {
  densityKilogramsPerCubicMeter: number;
  soundMetersPerSecond: number;
};

/** A blade's angle is given here, as a share of the radius. @internal */
export const PITCH_STATION = 0.75;
