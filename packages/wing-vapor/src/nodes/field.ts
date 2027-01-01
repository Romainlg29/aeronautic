import type { FloatNode, Vector3Node } from "@aeronautic/core";
import type { Texture } from "three";
import { vec3, abs, select, float, max, min, If } from "three/tsl";
import type { VaporEffects } from "../types";
import { edgePart } from "./edgeVortices";
import { type VaporFieldNodes, type Part, FAR, joined } from "./fieldShared";
import type { VaporSpans } from "./spans";
import { tipVortices, tipVortex } from "./tipVortices";
import { conePart } from "./vaporCone";
import { wingPart } from "./wingSheet";

/** What the field is read from. */
export type VaporFieldSources = {
  /** The field's numbers */
  field: VaporFieldNodes;

  /** The wing's tables, as `createShapeTexture` makes them */
  shape: Texture;

  /** The tip vortices' trails, as `createTrailTexture` makes them */
  trails: Texture;
};

/** The parts of the field that can be left out. */
export type VaporParts = Pick<
  VaporEffects,
  "tipVortices" | "leadingEdgeVortices" | "wingSheet" | "cone"
>;

/**
 * The field at one point, and what a march needs to skip by.
 * @internal
 */
export type VaporSample = Part & {
  /** How far the point is from anything but the tips that can fog */
  untipped: FloatNode;

  /** How far it is from the cone */
  cone: FloatNode;
};

const nearest = (parts: readonly Part[]): FloatNode =>
  parts.reduce<FloatNode>(
    (closest, part) => min(closest, part.outside),
    float(FAR),
  );

const partOf = (joinedPart: Vector3Node): Part => ({
  deficit: joinedPart.x,
  outside: joinedPart.y,
  step: joinedPart.z,
});

/** Everything but the tips, and the cone among it */
const untippedParts = (
  { field, shape }: VaporFieldSources,
  point: Vector3Node,
  effects: VaporParts,
): { parts: Part[]; cone: FloatNode } => {
  const folded = vec3(point.x, point.y, abs(point.z));

  // Which wing: the field is folded, but a roll or a sideslip loads one more
  const side = select(point.z.lessThan(0), float(-1), float(1));
  const parts: Part[] = [];

  if (effects.leadingEdgeVortices) {
    parts.push(edgePart(field, shape, folded, side));
  }

  if (effects.wingSheet) parts.push(wingPart(field, shape, folded, side));

  if (!effects.cone) return { parts, cone: float(FAR) };

  const cone = conePart(field, point);

  return { parts: [...parts, cone], cone: cone.outside };
};

/**
 * The tips along a ray, each side by itself: a ray that misses its tubes
 * needs nothing of it but what it adds to another part's fog.
 */
const tipsAlongRay = (
  { field, trails }: VaporFieldSources,
  point: Vector3Node,
  spans: VaporSpans,
  untipped: FloatNode,
): Part[] => {
  const inside = untipped.lessThanEqual(0);

  return spans.tips.map((span, index) => {
    const tip = vec3(0, FAR, FAR).toVar();

    If(span.enter.lessThan(span.leave).or(inside), () => {
      tip.assign(
        tipVortices(field, trails, point, [float(index === 0 ? 1 : -1)]),
      );
    });

    return partOf(tip);
  });
};

/**
 * The whole field at one point, apart: a march in clear air needs the
 * distance alone, and need not work out the rest.
 * @param sources The field, the wing's tables and the trails
 * @param point The point, z not folded
 * @param effects Which parts are compiled in
 * @param spans The ray's stretches from `vaporSpans`, for a march: the tips'
 *   trails are then only followed where they count
 * @returns The field there
 * @internal
 */
export const vaporFieldParts = (
  sources: VaporFieldSources,
  point: Vector3Node,
  effects: VaporParts,
  spans?: VaporSpans,
): VaporSample => {
  const rest = untippedParts(sources, point, effects);
  const untipped = spans ? nearest(rest.parts).toVar() : nearest(rest.parts);
  const parts = [...rest.parts];

  if (effects.tipVortices) {
    parts.push(
      ...(spans
        ? tipsAlongRay(sources, point, spans, untipped)
        : [partOf(tipVortex(sources.field, sources.trails, point))]),
    );
  }

  return {
    deficit: parts.reduce<FloatNode>(
      (sum, part) => sum.add(part.deficit),
      float(0),
    ),
    outside: nearest(parts),
    // Never past a finer part's edge: a thick one's step leaps a thin trail
    step: parts.reduce<FloatNode>(
      (finest, part) => min(finest, max(part.outside, part.step)),
      float(FAR),
    ),
    untipped,
    cone: rest.cone,
  };
};

/**
 * The whole field at one point.
 * @param sources The field, the wing's tables and the trails
 * @param point The point, z not folded
 * @param effects Which parts are compiled in
 * @returns The deficit, how far the point is from anything that can fog, and
 *   the step to take there if it is inside something
 * @example
 * ```tsx
 * import type { Vector3Node } from "@aeronautic/core";
 * import { type VaporFieldSources, vaporField } from "@aeronautic/wing-vapor/nodes";
 * import { Fn } from "three/tsl";
 *
 * declare const sources: VaporFieldSources;
 *
 * const deficit = Fn(([point]: [Vector3Node]) =>
 *   vaporField(sources, point, {
 *     tipVortices: true,
 *     leadingEdgeVortices: true,
 *     wingSheet: true,
 *     cone: true,
 *   }),
 * );
 *
 * console.log(deficit);
 * ```
 */
export const vaporField = (
  sources: VaporFieldSources,
  point: Vector3Node,
  effects: VaporParts,
): Vector3Node => joined(vaporFieldParts(sources, point, effects));
