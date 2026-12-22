import type { Vector3Node, Vector4Node, FloatNode } from "@aeronautic/core";
import type { Texture } from "three";
import { texture, vec2, clamp, float, vec3, max, select, exp } from "three/tsl";
import type { VaporConstants } from "../shaderConstants";
import type { VaporField } from "../vaporTypes";
import { SHAPE_STATIONS } from "../wingShape";

// The pressure field, as TSL
// See docs/design/wing-vapor.md

/**
 * The field's numbers, as float nodes: uniforms, in the material.
 */
export type VaporFieldNodes = {
  [Key in keyof (VaporField & VaporConstants)]: FloatNode;
};

/**
 * How many rows the wing's table texture has: the stations along the span,
 * their loading, and the leading-edge vortex's path.
 */
export const SHAPE_ROWS = 3;

/**
 * One row of the shape texture, between its texels.
 * @param shape The texture
 * @param share How far along the row, 0 to 1
 * @param row Which row
 * @returns The four channels
 * @internal
 */
export const shapeRow = (
  shape: Texture,
  share: FloatNode,
  row: number,
): Vector4Node =>
  texture(
    shape,
    vec2(
      clamp(share, 0, 1)
        .mul(SHAPE_STATIONS - 1)
        .add(0.5)
        .div(SHAPE_STATIONS),
      (row + 0.5) / SHAPE_ROWS,
    ),
  ).level(float(0)) as unknown as Vector4Node;

// Further than anything is from anything, for a part that is switched off
/** @internal */
export const FAR = 1e5;

// What one station's loading is held within, in a roll or a sideslip, as on
// the CPU
/** @internal */
export const SIDE_LOADING: [number, number] = [0.2, 1.8];

/**
 * One part of the field at one point: its deficit, how far the point is
 * outside where it can fog, and how fine a step it needs there. Apart, so a
 * march in clear air works out the distance alone.
 * @internal
 */
export type Part = { deficit: FloatNode; outside: FloatNode; step: FloatNode };

/**
 * A part as one vector, as the exported parts give it.
 * @param part The part
 * @returns The deficit, the distance and the step
 * @internal
 */
export const joined = (part: Part): Vector3Node =>
  vec3(part.deficit, part.outside, part.step);

/**
 * A Scully vortex's pressure deficit.
 * @param field The field
 * @param circulation Its circulation
 * @param radius2 How far from its axis, squared
 * @param core2 Its core radius, squared
 * @returns The deficit
 * @internal
 */
export const vortexDeficit = (
  field: VaporFieldNodes,
  circulation: FloatNode,
  radius2: FloatNode,
  core2: FloatNode,
): FloatNode =>
  field.vortexKelvin
    .mul(circulation)
    .mul(circulation)
    .div(max(radius2.add(core2), 1e-6));

/**
 * Hold a deficit to what a pocket can reach.
 * @param deficit The linear theory's deficit
 * @param cap The most it may be
 * @returns The deficit, eased into the cap
 * @internal
 */
export const capped = (deficit: FloatNode, cap: FloatNode): FloatNode =>
  select(
    deficit.greaterThan(0),
    cap.mul(exp(deficit.negate().div(max(cap, 1e-4))).oneMinus()),
    deficit,
  );

/**
 * Kármán–Tsien, with its β and M²/2(1+β) worked out already.
 * @param incompressible The low speed pressure coefficient
 * @param beta β
 * @param kt M²/2(1+β)
 * @returns The compressible one
 * @internal
 */
export const karmanTsien = (
  incompressible: FloatNode,
  beta: FloatNode,
  kt: FloatNode,
): FloatNode =>
  incompressible.div(max(beta.add(kt.mul(incompressible)), beta.mul(0.5)));
