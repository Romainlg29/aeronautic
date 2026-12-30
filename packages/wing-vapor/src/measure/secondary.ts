import { type SecondarySurface, SHAPE_STATIONS } from "../wingShape";
import type { Column } from "./columns";

// The fewest stations out from the body a canard or a tailplane needs, to be
// one rather than a stray: a few tenths of a metre on a fighter
const MIN_SECOND_STATIONS = 4;

// The fewest pixels along the chord a canard's or a tailplane's section
// needs, to be one rather than a stray edge
/** @internal */
export const MIN_SECOND_PIXELS = 3;

/**
 * A canard or a tailplane: the second run along the chord, station after
 * station out from the body, until it stops.
 * @param columns Every station's column
 * @param rootStation Where the wing leaves the body
 * @param semispan The wing's semispan
 * @returns The surface, or null if there is none
 * @internal
 */
export const measureSecondary = (
  columns: readonly (Column | null)[],
  rootStation: number,
  semispan: number,
): SecondarySurface | null => {
  const step = semispan / (SHAPE_STATIONS - 1);

  let tip = -1;
  let area = 0;
  let isCanard: boolean | null = null;

  for (let station = rootStation; station < SHAPE_STATIONS; station++) {
    const second = columns[station]?.second;
    const wing = columns[station];

    if (!second || !wing) {
      break;
    }

    const isAhead = second.leading < wing.leading;

    // Past a canard's tip the next one is a tailplane's
    isCanard ??= isAhead;

    if (isAhead !== isCanard) {
      break;
    }

    tip = station;
    area += (second.trailing - second.leading) * step;
  }

  if (tip < rootStation + MIN_SECOND_STATIONS - 1) {
    return null;
  }

  // Its outermost section, and the one inboard of it, for a steadier tip
  const outer = columns[tip]!.second!;
  const inner = columns[Math.max(tip - 1, rootStation)]!.second!;
  const semispanMeters = (tip + 0.5) * step;

  // Carried on through the body, as the wing's area is
  const rootChord = columns[rootStation]!.second!;

  area += (rootChord.trailing - rootChord.leading) * rootStation * step;

  return {
    kind: isCanard === true ? "canard" : "tail",
    semispanMeters,
    tipLeadingMeters: (outer.leading + inner.leading) / 2,
    tipChordMeters: Math.max(
      (outer.trailing - outer.leading + inner.trailing - inner.leading) / 2,
      step,
    ),
    tipHeightMeters: (outer.mid + inner.mid) / 2,
    areaSquareMeters: area * 2,
  };
};
