// Where the instances are measured from, and when that place stops working
// See docs/design/afterburner.md

/**
 * How far the anchor may sit from the nozzles it measures, in metres
 * See docs/design/afterburner.md.
 */
export const MAX_ANCHOR_DISTANCE_METERS = 1000;

/**
 * Whether an anchor is still close enough to measure a nozzle from.
 * @param anchor Where the anchor was planted
 * @param nozzleX Where the nozzle actually is
 * @param nozzleY Its second coordinate
 * @param nozzleZ And its third
 * @returns Whether the instances need measuring from somewhere else
 * @example
 * ```tsx
 * import { anchorAdrift } from "@aeronautic/afterburner/physics";
 *
 * declare const anchor: { x: number; y: number; z: number };
 *
 * console.log(anchorAdrift(anchor, 0, 0, 6.5) ? "place it again" : "still at the nozzle");
 * ```
 */
export const anchorAdrift = (
  anchor: Readonly<{ x: number; y: number; z: number }>,
  nozzleX: number,
  nozzleY: number,
  nozzleZ: number,
): boolean => {
  const east = nozzleX - anchor.x;
  const north = nozzleY - anchor.y;
  const up = nozzleZ - anchor.z;

  return (
    east * east + north * north + up * up >
    MAX_ANCHOR_DISTANCE_METERS * MAX_ANCHOR_DISTANCE_METERS
  );
};
