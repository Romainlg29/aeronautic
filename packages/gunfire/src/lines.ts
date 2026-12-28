import { createQuadGeometry, sendQuads } from "@aeronautic/core";
import type {
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Vector3,
} from "three";

// Everything the guns draw is a Gaussian swept along a line
// See docs/design/gunfire.md

const ATTRIBUTES = ["lineStart", "lineEnd", "lineLight"] as const;

/** What a line torn by eddies has too: which it is, so no two are alike */
const TORN_ATTRIBUTES = [...ATTRIBUTES, "lineTear"] as const;

const written = (geometry: InstancedBufferGeometry, name: string) =>
  geometry.getAttribute(name) as InstancedBufferAttribute;

/**
 * Room for so many lines.
 * @param count The most lines
 * @param isTorn Whether they are drawn with the "dust" material
 * @returns The geometry
 * @internal
 */
export const createLineGeometry = (
  count: number,
  isTorn = false,
): InstancedBufferGeometry =>
  createQuadGeometry("line", count, isTorn ? TORN_ATTRIBUTES : ATTRIBUTES);

/**
 * Lay one end of a line.
 * @param geometry The lines
 * @param line Which one: twice its index, and one more for its far end
 * @param point Where, in the camera's view space
 * @param sigma How wide it is there, metres
 * @hot
 * @internal
 */
export const layEnd = (
  geometry: InstancedBufferGeometry,
  line: number,
  point: Vector3,
  sigma: number,
) => {
  written(geometry, line % 2 === 0 ? "lineStart" : "lineEnd").setXYZW(
    Math.floor(line / 2),
    point.x,
    point.y,
    point.z,
    sigma,
  );
};

/**
 * Lay a line's light.
 * @param geometry The lines
 * @param index Which one
 * @param rgb Its colour
 * @param amount Candela for a light, m² of light stopped for smoke
 * @hot
 * @internal
 */
export const layLight = (
  geometry: InstancedBufferGeometry,
  index: number,
  rgb: readonly [number, number, number],
  amount: number,
) => {
  written(geometry, "lineLight").setXYZW(index, rgb[0], rgb[1], rgb[2], amount);
};

/**
 * Say which torn line one is.
 * @param geometry The lines
 * @param index Which one
 * @param seed Its own number
 * @hot
 * @internal
 */
export const layTear = (
  geometry: InstancedBufferGeometry,
  index: number,
  seed: number,
) => {
  written(geometry, "lineTear").setX(index, seed);
};

/**
 * Draw the first lines, and send only those to the GPU.
 * @param geometry The lines
 * @param count How many were laid
 * @hot
 * @internal
 */
export const linesLaid = (geometry: InstancedBufferGeometry, count: number) => {
  // Still drawn with none, as a line that gives no light
  if (count === 0) written(geometry, "lineLight").setXYZW(0, 0, 0, 0, 0);

  sendQuads(
    geometry,
    geometry.hasAttribute("lineTear") ? TORN_ATTRIBUTES : ATTRIBUTES,
    count,
  );
};
