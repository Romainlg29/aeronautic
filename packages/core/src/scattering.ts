import { exp, float, sign, sqrt } from "three/tsl";
import type { FloatNode } from "./nodeTypes";

/**
 * Henyey and Greenstein's phase function: how much of the light that small
 * things scatter goes each way.
 * @param cosine The cosine of the angle it is turned by, 1 straight on
 * @param asymmetry How far forward, their g: 0 every way alike
 * @returns The share of it, a steradian
 * @example
 * ```tsx
 * import { henyeyGreenstein } from "@aeronautic/core";
 *
 * console.log(henyeyGreenstein(1, 0)); // 1 / 4π
 * ```
 * @hot
 */
export const henyeyGreenstein = (cosine: number, asymmetry: number): number => {
  const square = asymmetry * asymmetry;
  const turned = Math.max(1 + square - 2 * asymmetry * cosine, 1e-6);

  return (1 - square) / (4 * Math.PI * turned * Math.sqrt(turned));
};

/**
 * The error function in a shader, to 1.3e-4 (Winitzki, 2008): the share of a
 * Gaussian on one side of a point.
 * @param x Where
 * @returns -1 to 1
 * @internal
 */
export const errorFunction = (x: FloatNode): FloatNode => {
  const square = x.mul(x);
  const bend = square.mul(0.147);
  const fall = square.mul(bend.add(4 / Math.PI)).div(bend.add(1));

  return sign(x).mul(sqrt(float(1).sub(exp(fall.negate())))) as FloatNode;
};
