import {
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Float32BufferAttribute,
  type Vector3,
} from "three";

// Everything the guns draw is a Gaussian swept along a line
// See docs/design/gunfire.md

const ATTRIBUTES = ["lineStart", "lineEnd", "lineLight"] as const;

const written = (geometry: InstancedBufferGeometry, name: string) =>
  geometry.getAttribute(name) as InstancedBufferAttribute;

/**
 * Room for so many lines, each one instance of a quad.
 * @param count The most lines
 * @returns The geometry
 * @internal
 */
export const createLineGeometry = (count: number): InstancedBufferGeometry => {
  const geometry = new InstancedBufferGeometry();

  // Which end, and which side
  geometry.setAttribute(
    "position",
    new Float32BufferAttribute([0, -1, 0, 1, -1, 0, 1, 1, 0, 0, 1, 0], 3),
  );
  geometry.setIndex([0, 1, 2, 0, 2, 3]);

  for (const name of ATTRIBUTES) {
    geometry.setAttribute(
      name,
      new InstancedBufferAttribute(new Float32Array(Math.max(count, 1) * 4), 4),
    );
  }

  // One line of nothing, so the pipeline is built before the first round
  geometry.instanceCount = 1;

  return geometry;
};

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
 * Draw the first lines, and send only those to the GPU.
 * @param geometry The lines
 * @param count How many were laid
 * @hot
 * @internal
 */
export const linesLaid = (geometry: InstancedBufferGeometry, count: number) => {
  // Still drawn with none, as a line that gives no light
  if (count === 0) written(geometry, "lineLight").setXYZW(0, 0, 0, 0, 0);

  const drawn = Math.max(count, 1);

  for (const name of ATTRIBUTES) {
    const attribute = written(geometry, name);

    attribute.clearUpdateRanges();
    attribute.addUpdateRange(0, drawn * 4);
    attribute.needsUpdate = true;
  }

  geometry.instanceCount = drawn;
};
