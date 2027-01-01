import type { DepthView } from "../../capture";
import type { WingAirframe } from "../wingAirframe";
import { thickestAt } from "./layers";

/**
 * The body inboard of the wing's root: where its nose is, how long it is, and
 * the round body of the same largest cross-section.
 * @param top The view from above and below
 * @param rootSpan Where the wing leaves the body
 * @returns The fuselage's dials
 * @internal
 */
export const measureBody = (
  top: DepthView,
  rootSpan: number,
): Pick<
  WingAirframe,
  | "noseMeters"
  | "fuselageLengthMeters"
  | "fuselageRadiusMeters"
  | "fuselageHeightMeters"
> => {
  const band = Math.max(rootSpan, top.cellMeters);

  let nose = Infinity;
  let tail = -Infinity;
  let largest = 0;
  let height = 0;

  for (let column = 0; column < top.width; column++) {
    const x = top.origin[0] + (column + 0.5) * top.cellMeters;

    let area = 0;
    let moment = 0;

    for (let row = 0; row < top.height; row++) {
      const span = top.origin[1] + (row + 0.5) * top.cellMeters;

      if (Math.abs(span) > band) {
        continue;
      }

      const pixel = row * top.width + column;
      const [near, far] = thickestAt(top, pixel);

      if (Number.isNaN(near)) {
        continue;
      }

      const depth = far - near;

      area += depth * top.cellMeters;
      moment += depth * top.cellMeters * ((far + near) / 2);
    }

    if (area <= 0) {
      continue;
    }

    nose = Math.min(nose, x - top.cellMeters / 2);
    tail = Math.max(tail, x + top.cellMeters / 2);

    if (area > largest) {
      largest = area;
      height = moment / area;
    }
  }

  if (!Number.isFinite(nose)) {
    return {
      noseMeters: 0,
      fuselageLengthMeters: 1e-3,
      fuselageRadiusMeters: 0,
      fuselageHeightMeters: 0,
    };
  }

  return {
    noseMeters: -nose,
    fuselageLengthMeters: tail - nose,
    fuselageRadiusMeters: Math.sqrt(largest / Math.PI),
    fuselageHeightMeters: height,
  };
};
