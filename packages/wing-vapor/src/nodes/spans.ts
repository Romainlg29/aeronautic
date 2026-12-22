import type {
  BooleanNode,
  Vector4Node,
  Vector3Node,
  FloatNode,
} from "@aeronautic/core";
import type { Texture } from "three";
import {
  clamp,
  max,
  min,
  floor,
  textureLoad,
  ivec2,
  int,
  mix,
  bool,
  select,
  float,
  sqrt,
  abs,
  Loop,
  If,
  vec3,
} from "three/tsl";
import type { Node } from "three/webgpu";
import { TRAIL_POINTS } from "../trails";
import { TUBE_VECTORS } from "../tubes";
import { FAR } from "./fieldShared";

// How far a bound may be trusted per metre it claims: the vortex paths bend,
// so their distances are not quite Euclidean
/** @internal */
export const BOUND_SAFETY = 0.85;

// And for the tips' trails, which bend. Each step onto the tangent squares the
// error over the bend's radius: two leave the nearest point centimetres out
/** @internal */
export const TRAIL_SAFETY = 0.85;

/**
 * Which segment of a trail a distance falls in, and how far through it.
 * @param along How far along the trail, metres
 * @param spacing How far apart its points are
 * @returns The segment's first point, and the share of the way to its second
 * @internal
 */
export const trailSegment = (along: FloatNode, spacing: FloatNode) => {
  const position = clamp(along.div(max(spacing, 1e-6)), 0, TRAIL_POINTS - 1);
  const index = min(floor(position), TRAIL_POINTS - 2);

  return { index, blend: position.sub(index) };
};

/**
 * A point along one trail and the point a spacing further on, as two
 * `trailAt`s would give them, from three texels rather than four: the two
 * share the middle one.
 * @param trails The trails' texture, a row each
 * @param row Which trail
 * @param along How far along it, metres, within its length
 * @param spacing How far apart its points are
 * @returns The point, and the one a spacing on, held at the trail's end
 * @internal
 */
export const trailSpan = (
  trails: Texture,
  row: Node<"int">,
  along: FloatNode,
  spacing: FloatNode,
): [Vector3Node, Vector3Node] => {
  const { index, blend } = trailSegment(along, spacing);

  // On the last segment the next point is the trail's end: the third texel
  // is the second again, and mixing it with itself gives it
  const from = textureLoad(trails, ivec2(int(index), row)).xyz;
  const to = textureLoad(trails, ivec2(int(index).add(1), row)).xyz;
  const after = textureLoad(
    trails,
    ivec2(int(min(index.add(2), TRAIL_POINTS - 1)), row),
  ).xyz;

  return [
    mix(from, to, blend) as unknown as Vector3Node,
    mix(to, after, blend) as unknown as Vector3Node,
  ];
};

/** A stretch of a ray: where it starts and ends, in metres along it */
type Span = { enter: FloatNode; leave: FloatNode };

/**
 * The stretches of one ray the field's parts can fog in, each at least as
 * long as the truth, for the parts compiled in.
 * @internal
 */
export type VaporSpans = {
  /** The tips' of the +z side, the wing's and the second's, then the -z's */
  tips: [Span, Span];

  /** Every part's together: past it the ray is in clear air to the end */
  enter: FloatNode;
  leave: FloatNode;
};

/**
 * What a ray is tested against before it is marched, as nodes: the tubes, as
 * `writeTube` writes them, and the box round both wings' surfaces.
 * @internal
 */
export type VaporBoundNodes = {
  tubes: { element: (index: Node<"int">) => Vector4Node };

  /**
   * Where in them the +z tips' end, the -z tips' and the rest's. A last below
   * zero is for bounds not written: every ray is then marched whole
   */
  positiveEnd: Node<"int">;
  negativeEnd: Node<"int">;
  end: Node<"int">;

  /** The wing's box, of no size when it cannot fog */
  wingMin: Vector3Node;
  wingMax: Vector3Node;
};

/**
 * Where a ray is inside a box, for a ray that starts at `origin`.
 * @param low The box's least corner, from the ray's start
 * @param high Its greatest
 * @param inverse One over the ray's direction
 * @returns The stretch, empty when the ray misses
 */
const boxSpan = (
  low: Vector3Node,
  high: Vector3Node,
  inverse: Vector3Node,
): Span => {
  const one = low.mul(inverse);
  const other = high.mul(inverse);
  const near = min(one, other);
  const far = max(one, other);

  return hitSpan(
    max(max(near.x, near.y), near.z),
    min(min(far.x, far.y), far.z),
    bool(true),
  );
};

/**
 * A stretch, or an empty one when there is nothing of it in front.
 * @param enter Where it starts
 * @param leave Where it ends
 * @param hit Whether there is one at all
 * @returns The stretch: an empty one ends before it starts, and joined to
 *   another leaves the other as it was
 */
const hitSpan = (
  enter: FloatNode,
  leave: FloatNode,
  hit: BooleanNode,
): Span => {
  const real = hit.and(leave.greaterThan(max(enter, 0)));

  return {
    enter: select(real, enter, float(FAR)),
    leave: select(real, leave, float(-FAR)),
  };
};

/**
 * Where a ray from the camera is inside one tube, cut square at its ends.
 * @param tubes The tubes
 * @param index Which one
 * @param direction Which way the ray runs, unit length
 * @returns The stretch, empty when the ray misses
 */
const tubeSpan = (
  tubes: VaporBoundNodes["tubes"],
  index: Node<"int">,
  direction: Vector3Node,
): Span => {
  const at = index.mul(TUBE_VECTORS);
  const axis = tubes.element(at).toVar();
  const off = tubes.element(at.add(1)).toVar();
  const ends = tubes.element(at.add(2));

  // Within the radius of its line: only the ray's part across it counts
  const along = direction.dot(axis.xyz).toVar();
  const quadratic = max(along.mul(along).oneMinus(), 1e-6).toVar();
  const linear = direction.dot(off.xyz).toVar();
  const discriminant = linear.mul(linear).sub(quadratic.mul(off.w)).toVar();
  const half = sqrt(max(discriminant, 0)).toVar();

  // And between its ends
  const slope = select(abs(along).lessThan(1e-6), float(1e-6), along).toVar();
  const one = ends.x.sub(axis.w).div(slope).toVar();
  const other = ends.y.sub(axis.w).div(slope).toVar();

  return hitSpan(
    max(linear.negate().sub(half).div(quadratic), min(one, other)).toVar(),
    min(linear.negate().add(half).div(quadratic), max(one, other)).toVar(),
    discriminant.greaterThan(0),
  );
};

/**
 * Where along a ray from the camera each part of the field can fog.
 * @param bounds What to test it against
 * @param origin The camera
 * @param direction Which way it runs, unit length
 * @returns The stretches
 * @internal
 */
export const vaporSpans = (
  bounds: VaporBoundNodes,
  origin: Vector3Node,
  direction: Vector3Node,
): VaporSpans => {
  // The tubes from one index to another, in one stretch
  const among = (from: Node<"int">, to: Node<"int">) => {
    const enter = float(FAR).toVar();
    const leave = float(-FAR).toVar();

    Loop(
      { start: from, end: to, type: "int", condition: "<" },
      ({ i }: { i: Node<"int"> }) => {
        const span = tubeSpan(bounds.tubes, i, direction);

        enter.assign(min(enter, span.enter));
        leave.assign(max(leave, span.leave));
      },
    );

    return { enter, leave };
  };

  const positive = among(int(0), bounds.positiveEnd);
  const negative = among(bounds.positiveEnd, bounds.negativeEnd);
  const rest = among(bounds.negativeEnd, bounds.end);

  If(bounds.wingMax.x.greaterThan(bounds.wingMin.x), () => {
    const steady = (component: FloatNode) =>
      select(abs(component).lessThan(1e-6), float(1e-6), component);
    const wing = boxSpan(
      bounds.wingMin.sub(origin),
      bounds.wingMax.sub(origin),
      vec3(1).div(
        vec3(steady(direction.x), steady(direction.y), steady(direction.z)),
      ),
    );

    rest.enter.assign(min(rest.enter, wing.enter));
    rest.leave.assign(max(rest.leave, wing.leave));
  });

  If(bounds.end.lessThan(0), () => {
    for (const span of [positive, negative]) {
      span.enter.assign(0);
      span.leave.assign(FAR);
    }
  });

  return {
    tips: [positive, negative],
    enter: min(rest.enter, min(positive.enter, negative.enter)),
    leave: max(rest.leave, max(positive.leave, negative.leave)),
  };
};
