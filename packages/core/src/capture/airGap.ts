import type { AirframeViews, DepthView } from "./captureTypes";
import { rasterise } from "./rasterise";
import { SLICE_TRIANGLES } from "./steps";

// Less air than this between two things, as a share of the longest side, is a
// slot in one of them
const LEAST_GAP = 0.015;
const LEAST_GAP_PIXELS = 2;

/** Clear air behind each pixel of the view from above: from and to a height */
type OpenAir = { from: Float32Array; to: Float32Array };

/** Whether nothing is between a depth and the outside, on either side of it */
const isClear = (view: DepthView, pixel: number, depth: number): boolean =>
  !(depth >= view.near[pixel] && depth <= view.far[pixel]);

/** The rows of the view from ahead between a pixel's two surfaces */
const rowsBetween = (
  { front, top }: AirframeViews,
  pixel: number,
): [number, number] => {
  const rowOf = (height: number) =>
    Math.floor((height - front.origin[0]) / top.cellMeters);

  return [rowOf(top.near[pixel]) + 1, rowOf(top.far[pixel])];
};

/** The tallest run of open rows: its first, and how many */
const tallest = (
  [first, end]: [number, number],
  isOpen: (up: number) => boolean,
): [number, number] => {
  let [best, bestFrom, count] = [0, 0, 0];

  for (let up = first; up < end; up++) {
    count = isOpen(up) ? count + 1 : 0;

    if (count > best) {
      best = count;
      bestFrom = up - count + 1;
    }
  }

  return [bestFrom, best];
};

/**
 * The tallest stretch behind one pixel that can be seen through from a side, or
 * else from ahead, where a duct may be the taller. The three views share their
 * pixels' edges
 */
const openStretch = (
  views: AirframeViews,
  pixel: number,
  least: number,
): [number, number] | null => {
  const { front, top, side } = views;
  const cell = top.cellMeters;
  const across = pixel % top.width;
  const out = (pixel - across) / top.width;
  const aft = top.origin[0] + (across + 0.5) * cell;
  const span = top.origin[1] + (out + 0.5) * cell;
  const rows = rowsBetween(views, pixel);
  const isOpenBeside = (up: number) =>
    isClear(side, up * side.width + across, span);
  const isOpenLevel = (up: number) =>
    isOpenBeside(up) || isClear(front, out * front.width + up, aft);

  for (const isOpen of [isOpenBeside, isOpenLevel]) {
    const [from, count] = tallest(rows, isOpen);

    // Of floats, a stretch of exactly the least may fall short
    if (count * cell >= least - 1e-6) {
      return [
        front.origin[0] + from * cell,
        front.origin[0] + (from + count) * cell,
      ];
    }
  }

  return null;
};

const findOpenAir = (views: AirframeViews): OpenAir => {
  const { top, min, max } = views;
  const longest = Math.max(max[0] - min[0], max[1] - min[1], max[2] - min[2]);
  const least = Math.max(
    LEAST_GAP * longest,
    LEAST_GAP_PIXELS * top.cellMeters,
  );
  const from = new Float32Array(top.near.length).fill(Number.NaN);
  const to = from.slice();

  for (let pixel = 0; pixel < from.length; pixel++) {
    if (!(top.far[pixel] - top.near[pixel] > least)) continue;

    const stretch = openStretch(views, pixel, least);

    if (!stretch) continue;

    [from[pixel], to[pixel]] = stretch;
  }

  return { from, to };
};

/**
 * Keeps the air that goes on to the outside, out along the span: seen through
 * from ahead, a straight duct is open too, and is inside of something.
 * @returns A height in the air of each pixel, NaN for none
 */
const dividers = (
  { top, side }: AirframeViews,
  { from, to }: OpenAir,
): Float32Array => {
  const heights = new Float32Array(from.length).fill(Number.NaN);
  const middle = Math.floor(-top.origin[1] / top.cellMeters);

  const follow = (out: number, outward: number) => {
    const isLast = out + outward < 0 || out + outward >= top.height;
    const span = top.origin[1] + (out + 0.5) * top.cellMeters;

    for (let across = 0; across < top.width; across++) {
      const pixel = out * top.width + across;
      const beside = pixel + outward * top.width;
      const height = (from[pixel] + to[pixel]) / 2;

      if (Number.isNaN(height)) continue;

      const up = Math.floor((height - side.origin[1]) / side.cellMeters);
      const goesOn =
        !Number.isNaN(heights[beside]) &&
        height >= from[beside] &&
        height <= to[beside];

      if (
        isLast ||
        goesOn ||
        isClear(top, beside, height) ||
        isClear(side, up * side.width + across, span)
      ) {
        heights[pixel] = height;
      }
    }
  };

  for (let out = top.height - 1; out > middle; out--) follow(out, 1);
  for (let out = 0; out <= middle; out++) follow(out, -1);

  return heights;
};

/** Whether a triangle's box on the view has any pixel that is split */
const isBeside = (
  { width, height, origin, cellMeters }: DepthView,
  between: Float32Array,
  triangles: Float32Array,
  at: number,
): boolean => {
  const pixelOf = (meters: number, start: number) =>
    Math.floor((meters - start) / cellMeters);
  const [x1, x2, x3] = [triangles[at], triangles[at + 3], triangles[at + 6]];
  const [z1, z2, z3] = [
    triangles[at + 2],
    triangles[at + 5],
    triangles[at + 8],
  ];
  const left = pixelOf(Math.min(x1, x2, x3), origin[0]);
  const right = Math.min(pixelOf(Math.max(x1, x2, x3), origin[0]), width - 1);
  const low = pixelOf(Math.min(z1, z2, z3), origin[1]);
  const high = Math.min(pixelOf(Math.max(z1, z2, z3), origin[1]), height - 1);

  for (let up = low; up <= high; up++) {
    for (let across = left; across <= right; across++) {
      if (!Number.isNaN(between[up * width + across])) return true;
    }
  }

  return false;
};

/**
 * Find where the view from above has one thing over another with open air
 * between, a tail over a wing, and what faces that air.
 * @param triangles Nine floats a triangle, in the canonical frame
 * @param views The views, taken
 * @yields {void} Between slices of the work
 * @returns The two heights, or undefined where nothing is over anything
 * @internal
 */
export const airGapSteps = function* airGapSteps(
  triangles: Float32Array,
  views: AirframeViews,
): Generator<void, DepthView["gap"]> {
  const between = dividers(views, findOpenAir(views));

  yield;

  if (between.every((height) => Number.isNaN(height))) return undefined;

  const above = new Float32Array(between.length).fill(Number.NaN);
  const below = above.slice();

  for (let pixel = 0; pixel < between.length; pixel++) {
    if (Number.isNaN(between[pixel])) continue;

    above[pixel] = Infinity;
    below[pixel] = -Infinity;
  }

  const target = {
    ...views.top,
    near: above,
    far: below,
    dividers: between,
  };
  const count = triangles.length / 9;

  for (let triangle = 0; triangle < count; triangle++) {
    if (isBeside(views.top, between, triangles, triangle * 9)) {
      rasterise(target, triangles, triangle, triangle + 1);
    }

    if (triangle % SLICE_TRIANGLES === SLICE_TRIANGLES - 1) yield;
  }

  return { bottom: below, top: above };
};
