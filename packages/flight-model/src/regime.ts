// Where the flow goes from one theory to the other. On its own, so that a
// worker loads it without the tables that are made with it

/**
 * Slower than this subsonic theory holds, and faster than that linear
 * @internal
 */
export const SUBSONIC = 0.9;
/** @internal */
export const SUPERSONIC = 1.2;

/**
 * Hold a number between two.
 * @param value The number
 * @param low The least
 * @param high The most
 * @returns It, held
 * @internal
 */
export const clamp = (value: number, low: number, high: number): number =>
  Math.min(Math.max(value, low), high);

/**
 * Hermite between two edges.
 * @param low Where it starts climbing
 * @param high Where it reaches one
 * @param value The value
 * @returns 0 to 1
 * @internal
 */
export const smoothstep = (
  low: number,
  high: number,
  value: number,
): number => {
  const share = clamp((value - low) / (high - low), 0, 1);

  return share * share * (3 - 2 * share);
};

/**
 * How supersonic the flow over a surface is: 0 to Mach 0.9, 1 from 1.2.
 * @param mach The Mach number
 * @returns The share
 * @internal
 */
export const supersonicShare = (mach: number): number =>
  smoothstep(SUBSONIC, SUPERSONIC, mach);
