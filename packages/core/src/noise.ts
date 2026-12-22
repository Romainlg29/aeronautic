import { Fn, mix, vec3 } from "three/tsl";
import type { FloatNode, Vector3Node } from "./nodeTypes";

// The noise the volumes are broken up with, as TSL

/**
 * A pseudo-random number in [0, 1) from a point, constant across a unit cell.
 * @param cell The point to hash, usually a lattice cell
 * @returns The hash
 * @example
 * ```tsx
 * import { hashCell } from "@aeronautic/core";
 * import { positionWorld } from "three/tsl";
 *
 * console.log(hashCell(positionWorld.floor()));
 * ```
 */
export const hashCell = /*@__PURE__*/ Fn(([cell]: [Vector3Node]) => {
  const point = cell
    .mul(0.3183099)
    .add(vec3(0.1, 0.2, 0.3))
    .fract()
    .mul(17);

  return point.x
    .mul(point.y)
    .mul(point.z)
    .mul(point.x.add(point.y).add(point.z))
    .fract();
}).setLayout({
  name: "aeronautic_hash_cell",
  type: "float",
  inputs: [{ name: "cell", type: "vec3" }],
}) as unknown as (cell: Vector3Node) => FloatNode;

/**
 * Smoothed value noise, with no grid showing in it.
 * @param point Where to sample it
 * @returns Noise in [0, 1]
 * @example
 * ```tsx
 * import { valueNoise } from "@aeronautic/core";
 * import { positionWorld } from "three/tsl";
 *
 * console.log(valueNoise(positionWorld.mul(4)));
 * ```
 */
export const valueNoise = /*@__PURE__*/ Fn(([point]: [Vector3Node]) => {
  const cell = point.floor().toVar();
  const offset = point.fract();

  // The smoothstep of the unit interval, which is what kills the lattice
  const eased = offset.mul(offset).mul(offset.mul(-2).add(3)).toVar();

  const corner = (x: number, y: number, z: number) =>
    hashCell(cell.add(vec3(x, y, z)));

  return mix(
    mix(
      mix(corner(0, 0, 0), corner(1, 0, 0), eased.x),
      mix(corner(0, 1, 0), corner(1, 1, 0), eased.x),
      eased.y,
    ),
    mix(
      mix(corner(0, 0, 1), corner(1, 0, 1), eased.x),
      mix(corner(0, 1, 1), corner(1, 1, 1), eased.x),
      eased.y,
    ),
    eased.z,
  );
}).setLayout({
  name: "aeronautic_value_noise",
  type: "float",
  inputs: [{ name: "point", type: "vec3" }],
}) as unknown as (point: Vector3Node) => FloatNode;
