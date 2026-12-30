// What the drawing of blades and the working out of their loads agree on
// See docs/design/propellers-and-rotors.md

/** A blade's pitch is given here, as a share of the radius. @internal */
export const PITCH_STATION = 0.75;

/** The most blades lift, as C_T over the solidity, before they stall. @internal */
export const MOST_BLADE_LOADING = 0.15;
