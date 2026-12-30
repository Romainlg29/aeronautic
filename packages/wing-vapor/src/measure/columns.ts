import type { DepthView } from "@aeronautic/core";
import { median, MEDIAN_THICKNESS } from "./fitting";
import { layeredRuns, type SectionPixel } from "./layers";

// Sections more than this many times as thick for their chord as the outer
// wing's are body
/** @internal */
export const BODY_THICKNESS = 2.5;

// A leading edge that moves forward faster than this per metre inboard has
// left the wing for the body's nose: tan 84 degrees, more swept than any wing
/** @internal */
export const BODY_LEAP = 9.5;

// Inboard of a nacelle, the wing resumes where its leading edge would have
// been: no more swept than this past it, tan 72 degrees, where a body's nose
// is far ahead
/** @internal */
export const RESUME_LEAP = 3;

// And with about the chord it had, within a factor of e^0.4, 1.5: the side
// of a body is far longer
/** @internal */
export const RESUME_CHORD = 0.4;

// The thickest a section is taken to be for its chord, against the wing's
// median: a wing's root is a little thicker than its tip, while the root of
// a fin or the side of a body read as section is far thicker
/** @internal */
export const ROOT_THICKNESS = 1.5;

// Pixels deeper than this many times their column's median are something
// standing on the section, a fin or a store, and not the section
const SECTION_DEPTH = 3;

// The fewest pixels along the chord a canard's or a tailplane's section
// needs, to be one rather than a stray edge
const MIN_SECOND_PIXELS = 3;

/**
 * Whether two stretches along the chord, a station apart, are of one surface.
 * @param inner One
 * @param outer The other
 * @param inner.leading Its leading edge
 * @param inner.trailing Its trailing edge
 * @param outer.leading Its leading edge
 * @param outer.trailing Its trailing edge
 * @returns Whether they are beside each other
 * @internal
 */
export const isBeside = (
  inner: { leading: number; trailing: number },
  outer: { leading: number; trailing: number },
): boolean => outer.leading < inner.trailing && outer.trailing > inner.leading;

/**
 * One column of the view from above: a station's edges, thickness and height.
 * @internal
 */
export type Column = {
  leading: number;
  trailing: number;
  thickness: number;
  mid: number;

  /**
   * The longest run ahead of it at the same station, a canard's, or else the
   * next longest, a tailplane's. With both, it is the canard's vortices that
   * show
   */
  second: { leading: number; trailing: number; mid: number } | null;

  /** Whether something else is over the wing or under it there */
  isLayered: boolean;
};

/** Only what is about as thin as a section is of it: a fin stands on it */
const withoutFins = (pixels: SectionPixel[]): SectionPixel[] => {
  const typical = median(pixels.map(({ depth }) => depth));

  return pixels.filter(
    ({ depth }) => depth <= SECTION_DEPTH * Math.max(typical, 1e-3),
  );
};

/** Every unbroken run of a row, the longest first */
const plainRuns = (
  top: DepthView,
  row: number,
  clear: number,
): SectionPixel[][] => {
  const pixels: SectionPixel[] = [];

  for (let column = 0; column < top.width; column++) {
    const pixel = row * top.width + column;
    const near = top.near[pixel];

    if (Number.isNaN(near)) {
      continue;
    }

    const far = top.far[pixel];

    pixels.push({
      x: top.origin[0] + column * top.cellMeters,
      depth: far - near,
      mid: (far + near) / 2,
    });
  }

  if (pixels.length === 0) return [];

  const section = withoutFins(pixels);

  // A tailplane or a canard shares the wing's stations, with clear air
  // between them along the chord: the wing is the longest unbroken run
  const runs: SectionPixel[][] = [section.slice(0, 1)];

  for (let index = 1; index < section.length; index++) {
    if (section[index].x - section[index - 1].x > clear) runs.push([]);

    runs.at(-1)!.push(section[index]);
  }

  return runs.toSorted((first, second) => second.length - first.length);
};

/**
 * Read one column of pixels across the chord, at one place along the span.
 * @param top The view from above and below
 * @param span Where along the span, signed
 * @param isFlat Whether to take what is over the wing for a part of it
 * @returns The column, or null if nothing is there
 * @internal
 */
export const readColumn = (
  top: DepthView,
  span: number,
  isFlat = false,
): Column | null => {
  const row = Math.floor((span - top.origin[1]) / top.cellMeters);

  if (row < 0 || row >= top.height) {
    return null;
  }

  const clear = top.cellMeters * 1.5;
  const layered = isFlat
    ? null
    : layeredRuns(top, row, { clear, fewest: MIN_SECOND_PIXELS });
  const runs =
    layered?.map((run) => withoutFins(run)) ?? plainRuns(top, row, clear);

  const longest = runs.at(0);

  if (!longest) return null;

  const others = runs.slice(1).filter((run) => run.length >= MIN_SECOND_PIXELS);
  const next = others.find((run) => run[0].x < longest[0].x) ?? others.at(0);

  return {
    leading: longest[0].x,
    trailing: longest.at(-1)!.x + top.cellMeters,
    thickness: median(longest.map(({ depth }) => depth)) / MEDIAN_THICKNESS,
    mid: median(longest.map(({ mid }) => mid)),
    second: next
      ? {
          leading: next[0].x,
          trailing: next.at(-1)!.x + top.cellMeters,
          mid: median(next.map(({ mid }) => mid)),
        }
      : null,
    isLayered: layered !== null,
  };
};

/**
 * The two wings' columns at one station, averaged.
 * @param right One wing's
 * @param left The other's
 * @returns The average, or whichever there is
 * @internal
 */
export const averageColumns = (
  right: Column | null,
  left: Column | null,
): Column | null => {
  if (!right || !left) {
    return right ?? left;
  }

  const second =
    right.second && left.second
      ? {
          leading: (right.second.leading + left.second.leading) / 2,
          trailing: (right.second.trailing + left.second.trailing) / 2,
          mid: (right.second.mid + left.second.mid) / 2,
        }
      : (right.second ?? left.second);

  return {
    leading: (right.leading + left.leading) / 2,
    trailing: (right.trailing + left.trailing) / 2,
    thickness: (right.thickness + left.thickness) / 2,
    mid: (right.mid + left.mid) / 2,
    second,
    isLayered: right.isLayered || left.isLayered,
  };
};
