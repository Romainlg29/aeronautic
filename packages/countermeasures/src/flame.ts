import type { Flare } from "./flare";

// The flame over its burn
// See docs/design/countermeasures.md, "The flame"

const smoothstep = (value: number, end: number): number => {
  const share = Math.min(Math.max(value / Math.max(end, 1e-6), 0), 1);

  return share * share * (3 - 2 * share);
};

/**
 * The share of its light a flame gives: rising as the fire spreads over the
 * grain, and falling at the end as the grain burns through in patches.
 * @param flare The flare
 * @param litSeconds How long it has been lit
 * @param burnSeconds How long it burns, from `burnTime`
 * @returns From 0 to 1
 * @example
 * ```tsx
 * import { FLARE } from "@aeronautic/countermeasures";
 * import { burnTime, flameStrength } from "@aeronautic/countermeasures/physics";
 *
 * console.log(flameStrength(FLARE.mju7, 0.04, burnTime(FLARE.mju7))); // 0.5
 * ```
 */
export const flameStrength = (
  flare: Flare,
  litSeconds: number,
  burnSeconds: number,
): number =>
  smoothstep(litSeconds, flare.riseSeconds) *
  smoothstep(burnSeconds - litSeconds, flare.fadeSeconds);

/**
 * How long the flame is against its mean: unsteady, as fire is. By its age,
 * so a replay flickers alike.
 * @param ageSeconds How long since the flare left
 * @returns About 1
 * @hot
 * @internal
 */
export const flameFlicker = (ageSeconds: number): number =>
  1 +
  0.14 * Math.sin(ageSeconds * 71) +
  0.1 * Math.sin(ageSeconds * 113 + 1.7) +
  0.06 * Math.sin(ageSeconds * 191 + 0.6);
