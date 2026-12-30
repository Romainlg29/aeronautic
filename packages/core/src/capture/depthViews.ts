import { airGapSteps } from "./airGap";
import type { AirframeViews, DepthView } from "./captureTypes";
import { rasterise } from "./rasterise";
import { SLICE_TRIANGLES, run } from "./steps";

/** The box every triangle is in, and how big a pixel of its views is */
type ViewBox = Pick<AirframeViews, "min" | "max"> & { cellMeters: number };

const boxRound = (triangles: Float32Array, resolution: number): ViewBox => {
  const min: ViewBox["min"] = [Infinity, Infinity, Infinity];
  const max: ViewBox["max"] = [-Infinity, -Infinity, -Infinity];

  for (const [index, value] of triangles.entries()) {
    const axis = index % 3;

    min[axis] = Math.min(min[axis], value);
    max[axis] = Math.max(max[axis], value);
  }

  if (!(max[0] >= min[0])) {
    throw new Error(
      "@aeronautic/core: nothing to capture. Load the model before capturing " +
        "it, and check that `filter` keeps its meshes and that they are visible.",
    );
  }

  const longest = Math.max(max[0] - min[0], max[1] - min[1], max[2] - min[2]);

  return {
    min,
    max,
    cellMeters: Math.max(longest, 1e-6) / Math.max(resolution, 2),
  };
};

/** One axis's pair of views, a slice of triangles at a time */
const viewSteps = function* viewSteps(
  triangles: Float32Array,
  { min, max, cellMeters }: ViewBox,
  axis: DepthView["axis"],
  across: DepthView["across"],
): Generator<void, DepthView> {
  // A pixel's margin round the box, so an edge on it is not lost
  const pixels = (along: number) =>
    Math.ceil((max[along] - min[along]) / cellMeters) + 2;
  const [horizontal, vertical] = across;
  const width = pixels(horizontal);
  const height = pixels(vertical);
  const near = new Float32Array(width * height).fill(Infinity);
  const far = new Float32Array(width * height).fill(-Infinity);
  const view: DepthView = {
    axis,
    across,
    width,
    height,
    origin: [min[horizontal] - cellMeters, min[vertical] - cellMeters],
    cellMeters,
    near,
    far,
  };
  const drawn = { ...view, dividers: null };
  const count = triangles.length / 9;

  for (let from = 0; from < count; from += SLICE_TRIANGLES) {
    rasterise(drawn, triangles, from, Math.min(from + SLICE_TRIANGLES, count));

    yield;
  }

  for (let pixel = 0; pixel < near.length; pixel++) {
    if (near[pixel] !== Infinity) continue;

    near[pixel] = Number.NaN;
    far[pixel] = Number.NaN;
  }

  return view;
};

/**
 * `depthViews`, as steps: it yields every few thousand triangles, so the
 * work can be spread over frames.
 * @param triangles Nine floats a triangle, in the canonical frame
 * @param resolution Pixels along the box's longest side
 * @yields {void} Between slices of the work
 * @returns The views
 * @example
 * ```tsx
 * import { runAsync, depthViewSteps, collectTriangles } from "@aeronautic/core";
 * import type { Object3D } from "three";
 *
 * declare const model: Object3D;
 *
 * const views = await runAsync(depthViewSteps(collectTriangles(model), 256));
 *
 * console.log(views.side.height);
 * ```
 */
export const depthViewSteps = function* depthViewSteps(
  triangles: Float32Array,
  resolution = 128,
): Generator<void, AirframeViews> {
  const box = boxRound(triangles, resolution);
  const front = yield* viewSteps(triangles, box, 0, [1, 2]);
  const top = yield* viewSteps(triangles, box, 1, [0, 2]);
  const side = yield* viewSteps(triangles, box, 2, [0, 1]);

  const views = { front, top, side, min: box.min, max: box.max };
  const gap = yield* airGapSteps(triangles, views);

  return gap ? { ...views, top: { ...top, gap } } : views;
};

/**
 * Rasterise triangles into the three pairs of views.
 * @param triangles Nine floats a triangle, in the canonical frame
 * @param resolution Pixels along the box's longest side
 * @returns The views
 * @example
 * ```tsx
 * import { depthViews, collectTriangles } from "@aeronautic/core";
 * import type { Object3D } from "three";
 *
 * declare const model: Object3D;
 *
 * const { top } = depthViews(collectTriangles(model), 256);
 *
 * console.log(top.width, top.height);
 * ```
 */
export const depthViews = (
  triangles: Float32Array,
  resolution = 128,
): AirframeViews => run(depthViewSteps(triangles, resolution));
