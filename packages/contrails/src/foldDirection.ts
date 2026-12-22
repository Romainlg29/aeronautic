import type { Vector3 } from "three";

/**
 * Fold a direction onto a square, two numbers for three: the octahedron's
 * faces laid flat, the lower four folded out to the corners.
 * @param direction The direction, of any length but none
 * @param target Where to write the two, each -1 to 1
 * @param offset Where in it
 * @hot
 * @internal
 */
export const foldDirection = (
  { x, y, z }: Readonly<Pick<Vector3, "x" | "y" | "z">>,
  target: Float32Array,
  offset: number,
) => {
  const size = Math.max(Math.abs(x) + Math.abs(y) + Math.abs(z), 1e-12);
  const columnShare = x / size;
  const rowShare = y / size;

  target[offset] =
    z < 0 ? (1 - Math.abs(rowShare)) * (columnShare < 0 ? -1 : 1) : columnShare;
  target[offset + 1] =
    z < 0 ? (1 - Math.abs(columnShare)) * (rowShare < 0 ? -1 : 1) : rowShare;
};
