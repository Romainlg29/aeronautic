// Where the flow goes from one theory to the other. On its own, so that a
// worker loads it without the tables that are made with it

/** Slower than this subsonic theory holds, and faster than that linear */
export const SUBSONIC = 0.9;
export const SUPERSONIC = 1.2;

/**
 * Hermite between two edges.
 * @param low Where it starts climbing
 * @param high Where it reaches one
 * @param value The value
 * @returns 0 to 1
 */
export const smoothstep = (
  low: number,
  high: number,
  value: number,
): number => {
  const t = Math.min(Math.max((value - low) / (high - low), 0), 1);

  return t * t * (3 - 2 * t);
};

/**
 * How supersonic the flow over a surface is: 0 to Mach 0.9, 1 from 1.2.
 * @param mach The Mach number
 * @returns The share
 */
export const supersonic_share = (mach: number): number =>
  smoothstep(SUBSONIC, SUPERSONIC, mach);
