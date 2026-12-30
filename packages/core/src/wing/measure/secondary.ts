import { type SecondarySurface, SHAPE_STATIONS } from "../wingShape";
import { isBeside, type Column } from "./columns";

// The fewest stations out from the body a canard or a tailplane needs, to be
// one rather than a stray: a few tenths of a metre on a fighter
const MIN_SECOND_STATIONS = 4;

// A second surface with this share of the wing's area is another wing, a
// biplane's or a tandem's, and lifts as a canard does wherever it is
const WING_SHARE = 0.5;

/** The chords of every station's wing outboard of the body, together */
const wingChords = (
  columns: readonly (Column | null)[],
  rootStation: number,
): number =>
  columns
    .slice(rootStation)
    .reduce(
      (sum, column) => sum + (column ? column.trailing - column.leading : 0),
      0,
    );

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
  let inboard: Column["second"] = null;

  for (let station = rootStation; station < SHAPE_STATIONS; station++) {
    const second = columns[station]?.second;

    // Past a canard's tip the next one is a tailplane's
    if (!second || (inboard && !isBeside(inboard, second))) {
      break;
    }

    inboard = second;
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
  const root = columns[rootStation]!;
  const rootChord = root.second!;
  const lifts =
    rootChord.leading < root.leading ||
    area >= WING_SHARE * wingChords(columns, rootStation) * step;

  area += (rootChord.trailing - rootChord.leading) * rootStation * step;

  return {
    kind: lifts ? "canard" : "tail",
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
