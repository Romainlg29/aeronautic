import { Vector3 } from "three";
import type { DepthView } from "./captureTypes";

/**
 * A triangle's corners, on the view: across and up it in pixels, whose
 * centres sit at half integers, and the depth
 */
const first = new Vector3();
const second = new Vector3();
const third = new Vector3();
const between = new Vector3();

/**
 * A view being written. With `dividers`, a height a pixel, it keeps instead what
 * is nearest to each: over it in `near` and under it in `far`
 * @internal
 */
export type DrawnView = DepthView & { dividers: Float32Array | null };

const write = (view: DrawnView, across: number, up: number, depth: number) => {
  const { width, height, near, far, dividers } = view;

  if (across < 0 || up < 0 || across >= width || up >= height) return;

  const pixel = up * width + across;

  // Of no height, NaN, nothing is over or under it
  const isOver = dividers === null || depth > dividers[pixel];
  const isUnder = dividers === null || depth <= dividers[pixel];

  if (isOver && depth < near[pixel]) near[pixel] = depth;
  if (isUnder && depth > far[pixel]) far[pixel] = depth;
};

/** Every pixel a side passes through, its depth interpolated along it */
const drawSide = (view: DrawnView, start: Vector3, end: Vector3) => {
  const steps =
    Math.ceil(Math.max(Math.abs(end.x - start.x), Math.abs(end.y - start.y))) *
    2;

  for (let step = 0; step <= steps; step++) {
    between.lerpVectors(start, end, steps > 0 ? step / steps : 0);
    write(view, Math.floor(between.x), Math.floor(between.y), between.z);
  }
};

/** Twice the area of a triangle on the view, by which way it is wound */
const area = (from: Vector3, to: Vector3, across: number, up: number) =>
  (from.x - across) * (to.y - up) - (from.y - up) * (to.x - across);

/** Every pixel whose centre is inside, at its depth by barycentric weights */
const fill = (view: DrawnView) => {
  const whole =
    (second.x - first.x) * (third.y - first.y) -
    (second.y - first.y) * (third.x - first.x);

  if (Math.abs(whole) < 1e-12) return;

  const left = Math.max(Math.floor(Math.min(first.x, second.x, third.x)), 0);
  const right = Math.min(
    Math.ceil(Math.max(first.x, second.x, third.x)),
    view.width - 1,
  );
  const low = Math.max(Math.floor(Math.min(first.y, second.y, third.y)), 0);
  const high = Math.min(
    Math.ceil(Math.max(first.y, second.y, third.y)),
    view.height - 1,
  );

  for (let up = low; up <= high; up++) {
    for (let across = left; across <= right; across++) {
      const ofFirst = area(second, third, across + 0.5, up + 0.5) / whole;
      const ofSecond = area(third, first, across + 0.5, up + 0.5) / whole;
      const ofThird = 1 - ofFirst - ofSecond;

      if (ofFirst < 0 || ofSecond < 0 || ofThird < 0) continue;

      write(
        view,
        across,
        up,
        ofFirst * first.z + ofSecond * second.z + ofThird * third.z,
      );
    }
  }
};

/**
 * Write triangles' depths into a view, keeping the nearest and the furthest.
 *
 * A triangle seen edge on covers no pixel's centre, so its sides are drawn
 * too, as lines: a thin wing seen from ahead is nothing but such triangles.
 * @param view The view, written
 * @param triangles Nine floats a triangle
 * @param from The first triangle to write
 * @param to One past the last
 * @internal
 */
export const rasterise = (
  view: DrawnView,
  triangles: Float32Array,
  from: number,
  to: number,
) => {
  const { axis, across, origin, cellMeters } = view;

  const read = (target: Vector3, at: number) =>
    target.set(
      (triangles[at + across[0]] - origin[0]) / cellMeters,
      (triangles[at + across[1]] - origin[1]) / cellMeters,
      triangles[at + axis],
    );

  for (let index = from * 9; index < to * 9; index += 9) {
    read(first, index);
    read(second, index + 3);
    read(third, index + 6);
    drawSide(view, first, second);
    drawSide(view, second, third);
    drawSide(view, third, first);
    fill(view);
  }
};
