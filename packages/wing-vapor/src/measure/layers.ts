import type { DepthView } from "@aeronautic/core";
import { median, MEDIAN_THICKNESS } from "./fitting";

/**
 * What is solid behind one pixel, along a chord.
 * @internal
 */
export type SectionPixel = { x: number; depth: number; mid: number };

// What is over or under a wing and thicker than this for its chord is a pod
const POD_THICKNESS = 0.2;

// Two wings of a biplane whose chords are this close are as long as each other
const AS_LONG = 0.95;

const pixelOf = (x: number, near: number, far: number): SectionPixel => ({
  x,
  depth: far - near,
  mid: (far + near) / 2,
});

/**
 * The part of the aircraft at a pixel that is body, where something is over it
 * or under it with air between: the thicker.
 * @param top The view from above and below
 * @param pixel The pixel
 * @returns Its least and its greatest height, NaN where nothing is
 * @internal
 */
export const thickestAt = (top: DepthView, pixel: number): [number, number] => {
  const [near, far] = [top.near[pixel], top.far[pixel]];
  const bottom = top.gap?.bottom[pixel] ?? Number.NaN;
  const upper = top.gap?.top[pixel] ?? Number.NaN;

  if (Number.isNaN(bottom)) return [near, far];

  return bottom - near > far - upper ? [near, bottom] : [upper, far];
};

/**
 * What is solid at a pixel, the lowest first. Right at the edge of what is over
 * another no view sees between them, and each is as thick as a pixel further in
 */
const solidsAt = (top: DepthView, pixel: number): [number, number][] => {
  const [near, far] = [top.near[pixel], top.far[pixel]];

  if (Number.isNaN(near)) return [];

  const { gap } = top;
  const beside = [pixel, pixel + 1, pixel - 1, pixel + 2, pixel - 2].find(
    (at) => gap !== undefined && near < gap.bottom[at] && far > gap.top[at],
  );

  if (beside === undefined || !gap) return [[near, far]];

  const bottom = near + gap.bottom[beside] - top.near[beside];
  const upper = far + gap.top[beside] - top.far[beside];

  return bottom < upper
    ? [
        [near, bottom],
        [upper, far],
      ]
    : [[near, far]];
};

/** Something that goes on along the chord at about one height */
type Chain = SectionPixel[];

/** How far a solid is from where a chain left off, or null if it is no part */
const apart = (
  chain: Chain,
  solid: SectionPixel,
  clear: number,
): number | null => {
  const last = chain.at(-1)!;
  const offset = Math.abs(last.mid - solid.mid);
  const reach = (last.depth + solid.depth) / 2 + clear;

  return solid.x > last.x && solid.x - last.x <= clear && offset < reach
    ? offset
    : null;
};

const addTo = (chains: Chain[], solid: SectionPixel, clear: number) => {
  let nearest: Chain | null = null;
  let least = Infinity;

  for (const chain of chains) {
    const offset = apart(chain, solid, clear);

    if (offset !== null && offset < least) {
      nearest = chain;
      least = offset;
    }
  }

  if (nearest) nearest.push(solid);
  else chains.push([solid]);
};

const chordOf = (run: readonly SectionPixel[], cellMeters: number) =>
  run.at(-1)!.x - run[0].x + cellMeters;

const heightOf = (run: readonly SectionPixel[]) =>
  median(run.map(({ mid }) => mid));

/** Whether another run is over or under some of one, and is no pod */
const isSurfaceOver = (
  run: SectionPixel[],
  other: SectionPixel[],
  cellMeters: number,
): "clear" | "surface" | "pod" => {
  const isOver = other[0].x <= run.at(-1)!.x && other.at(-1)!.x >= run[0].x;

  if (!isOver) return "clear";

  const thickness = median(other.map(({ depth }) => depth)) / MEDIAN_THICKNESS;

  return thickness < POD_THICKNESS * chordOf(other, cellMeters)
    ? "surface"
    : "pod";
};

/**
 * The runs along the chord where some are over others with air between: the
 * wing first, then the longest.
 * @param top The view from above and below
 * @param row Which row of its pixels
 * @param limits The most air along the chord inside of one, metres, and the
 *   fewest pixels of one
 * @returns The runs, or null where no surface is over the wing or under it
 * @internal
 */
export const layeredRuns = (
  top: DepthView,
  row: number,
  { clear, fewest }: { clear: number; fewest: number },
): SectionPixel[][] | null => {
  if (!top.gap) return null;

  const { cellMeters } = top;
  const chains: Chain[] = [];

  for (let column = 0; column < top.width; column++) {
    const x = top.origin[0] + column * cellMeters;

    for (const [near, far] of solidsAt(top, row * top.width + column)) {
      addTo(chains, pixelOf(x, near, far), clear);
    }
  }

  const runs = chains
    .filter((chain) => chain.length >= fewest)
    .toSorted((first, second) => second.length - first.length);

  if (runs.length < 2) return null;

  // Of two as long as each other the higher, whichever a pixel makes longer
  const [wing] = runs
    .filter((run) => run.length >= AS_LONG * runs[0].length)
    .toSorted((first, second) => heightOf(second) - heightOf(first));
  const others = runs
    .filter((run) => run !== wing)
    .map((run) => ({ run, is: isSurfaceOver(wing, run, cellMeters) }));

  if (!others.some(({ is }) => is === "surface")) return null;

  return [
    wing,
    ...others.filter(({ is }) => is !== "pod").map(({ run }) => run),
  ];
};
