import type { DepthView } from "@aeronautic/core";
import { median, MEDIAN_THICKNESS } from "./fitting";
import { MIN_SECOND_PIXELS } from "./secondary";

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
};

/**
 * Read one column of pixels across the chord, at one place along the span.
 * @param top The view from above and below
 * @param span Where along the span, signed
 * @returns The column, or null if nothing is there
 * @internal
 */
export const readColumn = (top: DepthView, span: number): Column | null => {
  const row = Math.floor((span - top.origin[1]) / top.cellMeters);

  if (row < 0 || row >= top.height) {
    return null;
  }

  const pixels: { x: number; depth: number; mid: number }[] = [];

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

  if (pixels.length === 0) {
    return null;
  }

  // A fin standing on the wing is tall where the wing is thin, and may run
  // past its trailing edge: only what is about as thin as the section is the
  // section
  const typical = median(pixels.map(({ depth }) => depth));
  const section = pixels.filter(
    ({ depth }) => depth <= SECTION_DEPTH * Math.max(typical, 1e-3),
  );

  // A tailplane or a canard shares the wing's stations, with clear air
  // between them along the chord: the wing is the longest unbroken run
  const runs: (typeof section)[] = [section.slice(0, 1)];

  for (let index = 1; index < section.length; index++) {
    if (section[index].x - section[index - 1].x > top.cellMeters * 1.5) {
      runs.push([]);
    }

    runs.at(-1)!.push(section[index]);
  }

  runs.sort((first, second) => second.length - first.length);

  const longest = runs[0];
  const others = runs.slice(1).filter((run) => run.length >= MIN_SECOND_PIXELS);
  const next = others.find((run) => run[0].x < longest[0].x) ?? others.at(0);

  const leading = longest[0].x;
  const trailing = longest.at(-1)!.x + top.cellMeters;
  const depths = longest.map(({ depth }) => depth);
  const mids = longest.map(({ mid }) => mid);

  return {
    leading,
    trailing,
    thickness: median(depths) / MEDIAN_THICKNESS,
    mid: median(mids),
    second: next
      ? {
          leading: next[0].x,
          trailing: next.at(-1)!.x + top.cellMeters,
          mid: median(next.map(({ mid }) => mid)),
        }
      : null,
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
  };
};
