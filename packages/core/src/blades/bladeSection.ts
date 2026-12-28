// A blade's section: its lift and drag at any angle
// See docs/design/propellers-and-rotors.md, "The section"

const LIFT_SLOPE = 5.7;

/** Where it lets go, off its angle of no lift, and over how much more */
const STALL_RADIANS = 0.26;
const STALL_SPREAD_RADIANS = 0.03;

const LEAST_DRAG = 0.009;
const DRAG_OF_LIFT = 0.0045;

/** What a stalled section still lifts, and a plate's drag across the wind */
const STALLED_LIFT = 0.45;
const PLATE_DRAG = 1.9;

/** Past this Mach number its shocks drag */
const DRAG_RISE_MACH = 0.78;
const DRAG_RISE = 20;

/** Prandtl and Glauert's rule is not trusted past it */
const FASTEST_SUBSONIC_MACH = 0.8;

/**
 * A section's coefficients, written in place.
 * @internal
 */
export type SectionLoads = { lift: number; drag: number };

/**
 * Work out a section's lift and drag.
 * @param angleRadians The air's angle to it, from where it lifts nothing
 * @param mach The air's Mach number past it
 * @param target Where to write them
 * @hot
 * @internal
 */
export const sectionLoads = (
  angleRadians: number,
  mach: number,
  target: SectionLoads,
) => {
  const subsonic = Math.min(mach, FASTEST_SUBSONIC_MACH);
  const attachedLift =
    (LIFT_SLOPE * angleRadians) / Math.sqrt(1 - subsonic * subsonic);
  const past = Math.abs(angleRadians) - STALL_RADIANS;
  const attached = 1 / (1 + Math.exp(past / STALL_SPREAD_RADIANS));
  const sine = Math.sin(angleRadians);
  const cosine = Math.cos(angleRadians);
  const stalledLift =
    2 * sine * cosine + Math.sign(angleRadians) * STALLED_LIFT * cosine;
  const rise = Math.max(mach - DRAG_RISE_MACH, 0);

  target.lift = attached * attachedLift + (1 - attached) * stalledLift;
  target.drag =
    LEAST_DRAG +
    DRAG_OF_LIFT * Math.min(attachedLift * attachedLift, 3) +
    (1 - attached) * PLATE_DRAG * sine * sine +
    DRAG_RISE * rise * rise;
};
