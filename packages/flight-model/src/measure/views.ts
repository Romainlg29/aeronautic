import type { DepthView } from "@aeronautic/core";

/**
 * How many pixels of a view hit something.
 * @param view The view
 * @returns Their area, m²
 * @internal
 */
export const silhouette = (view: DepthView): number => {
  let hit = 0;

  for (const near of view.near) if (!Number.isNaN(near)) hit++;

  return hit * view.cellMeters * view.cellMeters;
};

/**
 * The coordinate a pixel's centre is at.
 * @param view The view
 * @param axis 0 along its width, 1 along its height
 * @param pixel Which
 * @returns Metres
 */
const at = (view: DepthView, axis: 0 | 1, pixel: number): number =>
  view.origin[axis] + (pixel + 0.5) * view.cellMeters;

/**
 * Read a view by the axes it is asked for, whichever way it is stored.
 * @param view The view
 * @param first The axis of the first index
 * @returns How many pixels each way, and the pixel at a pair of them
 * @internal
 */
export const oriented = (view: DepthView, first: number) => {
  const straight = view.across[0] === first;

  return {
    along: straight ? view.width : view.height,
    across: straight ? view.height : view.width,
    pixel: (along: number, across: number) =>
      straight ? across * view.width + along : along * view.width + across,
    first: (along: number) => at(view, straight ? 0 : 1, along),
    second: (across: number) => at(view, straight ? 1 : 0, across),
  };
};
