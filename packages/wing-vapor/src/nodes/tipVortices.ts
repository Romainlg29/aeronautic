import type { Vector3Node, FloatNode } from "@aeronautic/core";
import type { Texture } from "three";
import {
  clamp,
  max,
  min,
  textureLoad,
  ivec2,
  int,
  mix,
  sign,
  select,
  vec3,
  If,
  float,
  exp,
  sqrt,
} from "three/tsl";
import type { Node } from "three/webgpu";
import { TRAIL_POINTS } from "../trails";
import { TIP_START_SHARE, BOUND_FLOOR } from "../vaporConstants";
import {
  type VaporFieldNodes,
  SIDE_LOADING,
  vortexDeficit,
  FAR,
} from "./fieldShared";
import { trailSegment, trailSpan, TRAIL_SAFETY } from "./spans";

/**
 * A point along one trail, between its points.
 * @param trails The trails' texture, a row each
 * @param row Which trail
 * @param along How far along it, metres
 * @param spacing How far apart its points are
 * @returns The point
 */
const trailAt = (
  trails: Texture,
  row: Node<"int">,
  along: FloatNode,
  spacing: FloatNode,
): Vector3Node => {
  const { index, blend } = trailSegment(along, spacing);

  const from = textureLoad(trails, ivec2(int(index), row)).xyz;
  const to = textureLoad(trails, ivec2(int(index).add(1), row)).xyz;

  return mix(from, to, blend) as unknown as Vector3Node;
};

/**
 * How much more than the symmetric loading a station carries, in a roll or
 * a sideslip, as `sideLoading` works it out.
 * @param field The field
 * @param span How far out, signed
 * @returns A multiplier on the loading
 * @internal
 */
export const sideLoading = (
  field: VaporFieldNodes,
  span: FloatNode,
): FloatNode =>
  clamp(
    field.rollBias
      .mul(span)
      .div(max(field.semispanMeters, 1e-3))
      .add(field.slipBias.mul(sign(span)))
      .add(1),
    SIDE_LOADING[0],
    SIDE_LOADING[1],
  );

/**
 * One lifting surface's tips, as nodes.
 */
type TipNodes = {
  leading: FloatNode;
  chord: FloatNode;
  height: FloatNode;
  semispan: FloatNode;
  circulation: FloatNode;
  core2: FloatNode;
  start2: FloatNode;
  rollup: FloatNode;
  growth: FloatNode;
  reach: FloatNode;
  bound: FloatNode;
  spacing: FloatNode;

  /** Its first row in the trails' texture: +z there, -z the next */
  row: number;
};

/**
 * The wing's tips, or a canard's or a tailplane's, from the uniforms.
 * @param field The field
 * @param which Which surface
 * @returns Its tips
 */
const tipNodes = (
  field: VaporFieldNodes,
  which: "wing" | "second",
): TipNodes =>
  which === "wing"
    ? {
        leading: field.tipLeadingMeters,
        chord: field.tipChordMeters,
        height: field.tipHeightMeters,
        semispan: field.semispanMeters,
        circulation: field.tipCirculation,
        core2: field.tipCore2SquareMeters,
        start2: field.tipStart2SquareMeters,
        rollup: field.tipRollupMeters,
        growth: field.tipGrowthMeters,
        reach: field.tipReachMeters,
        bound: field.tipBoundMeters,
        spacing: field.trailSpacingMeters,
        row: 0,
      }
    : {
        leading: field.secondTipLeadingMeters,
        chord: field.secondTipChordMeters,
        height: field.secondTipHeightMeters,
        semispan: field.secondSemispanMeters,
        circulation: field.secondCirculation,
        core2: field.secondCore2SquareMeters,
        start2: field.secondStart2SquareMeters,
        rollup: field.secondRollupMeters,
        growth: field.secondGrowthMeters,
        reach: field.secondReachMeters,
        bound: field.secondBoundMeters,
        spacing: field.secondSpacingMeters,
        row: 2,
      };

/** One tip of one surface, and the trail it leaves */
type TipSideNodes = {
  field: VaporFieldNodes;
  trails: Texture;
  tip: TipNodes;

  /** +1 or -1, which tip */
  side: FloatNode;
};

/** The nearest point of a tip vortex's axis, and how far along its trail */
type TipAxis = { along: FloatNode; ahead: Node<"bool">; axis: Vector3Node };

/**
 * Onto the straight trail, then twice onto the trail's own tangent, as
 * `nearestAlong` does.
 */
const tipAxis = (
  { field, trails, tip, side }: TipSideNodes,
  position: Vector3Node,
): TipAxis => {
  const row = int(select(side.greaterThan(0), tip.row, tip.row + 1)).toVar();
  const lengthMeters = tip.spacing.mul(TRAIL_POINTS - 1);

  // From the tip's trailing edge, the trail's first point, along the stream
  const start = textureLoad(trails, ivec2(int(0), row)).xyz;
  const along = position
    .sub(start)
    .dot(vec3(field.cosAlpha, field.sinAlpha, field.flowZ))
    .toVar();
  const ahead = along.lessThan(0);

  // Ahead of the trailing edge the vortex is forming along the tip chord
  const axis = vec3(
    clamp(position.x, tip.leading, tip.leading.add(tip.chord)),
    tip.height,
    tip.semispan.mul(side),
  ).toVar() as unknown as Vector3Node & { assign(value: Vector3Node): void };

  // The trail's lookups are the dearest part of the field, and a point over
  // the wing has no need of them
  If(ahead.not(), () => {
    for (let step = 0; step < 2; step++) {
      const here = clamp(along, 0, lengthMeters);
      const [at, next] = trailSpan(trails, row, here, tip.spacing);
      const tangent = next.sub(at).normalize();

      along.assign(max(here.add(position.sub(at).dot(tangent)), 0));
    }

    axis.assign(trailAt(trails, row, along, tip.spacing));
  });

  return { along, ahead, axis };
};

/**
 * What the vortex is so far along: from a share of the circulation round a
 * thin core to all of it round the rolled-up one, as on the CPU.
 */
const rolledUp = (
  { field, tip, side }: TipSideNodes,
  { along, ahead }: TipAxis,
  position: Vector3Node,
): { circulation: FloatNode; core2: FloatNode } => {
  const trailed = max(along, 0);
  const rolled = float(1).sub(exp(trailed.negate().div(max(tip.rollup, 1e-3))));
  const formed = select(
    ahead,
    clamp(position.x.sub(tip.leading).div(tip.chord), 0, 1).mul(
      TIP_START_SHARE,
    ),
    rolled.mul(1 - TIP_START_SHARE).add(TIP_START_SHARE),
  );

  return {
    core2: tip.start2
      .add(tip.core2.sub(tip.start2).mul(rolled))
      .add(tip.growth.mul(trailed)),
    circulation: tip.circulation
      .mul(formed)
      .mul(sideLoading(field, tip.semispan.mul(side))),
  };
};

/**
 * One tip vortex at one point: its deficit, how far the point is outside the
 * tube it can fog in, and how fine a step it needs there.
 * @param nodes The tip
 * @param position The point, not folded
 * @returns The deficit, the distance and the step
 */
const tipSide = (nodes: TipSideNodes, position: Vector3Node): Vector3Node => {
  const { field, tip } = nodes;
  const nearest = tipAxis(nodes, position);
  const offset = position.sub(nearest.axis);
  const radius2 = offset.dot(offset);
  const { circulation, core2 } = rolledUp(nodes, nearest, position);
  const deficit = vortexDeficit(field, circulation, radius2, core2);

  // How wide the tube is here, where Γ²k/(r² + a²) falls to what condenses:
  // down the trail the core has grown and the tube thins, or closes
  const needed = max(field.saturationDeficit, BOUND_FLOOR);
  const wide2 = field.vortexKelvin
    .mul(circulation)
    .mul(circulation)
    .div(needed)
    .sub(core2);
  const wide = min(sqrt(max(wide2, 0)).mul(1.15).add(0.1), tip.bound);

  // A curved trail's nearest point can land a little past it: the distance is
  // not trusted in full, nor for more than a few tube widths at once
  const outside = min(
    sqrt(radius2)
      .sub(wide)
      .add(max(nearest.along.sub(tip.reach), 0))
      .mul(TRAIL_SAFETY),
    tip.bound.mul(4).add(1),
  );

  return vec3(
    deficit,
    select(tip.bound.greaterThan(0), outside, float(FAR)),
    clamp(sqrt(core2).mul(0.4), 0.03, 1.5),
  );
};

/**
 * Every tip vortex at one point, each along its own trail: the wing's, and a
 * canard's or a tailplane's.
 * @param field The field
 * @param trails The trails' texture
 * @param point The point, not folded
 * @returns The deficit, the distance outside the nearest tube and the step
 * @example
 * ```tsx
 * import { type VaporFieldNodes, tipVortex } from "@aeronautic/wing-vapor/nodes";
 * import type { Texture } from "three";
 * import { vec3 } from "three/tsl";
 *
 * declare const field: VaporFieldNodes;
 * declare const trails: Texture;
 *
 * const deficit = tipVortex(field, trails, vec3(8, 0, 6));
 *
 * console.log(deficit);
 * ```
 */
export const tipVortex = (
  field: VaporFieldNodes,
  trails: Texture,
  point: Vector3Node,
): Vector3Node => tipVortices(field, trails, point, [float(1), float(-1)]);

/**
 * Some of the tip vortices at one point.
 * @param field The field
 * @param trails The trails' texture
 * @param point The point, not folded
 * @param sides Which tips: those at +z, at -z or both
 * @returns The deficit, the distance outside the nearest tube and the step
 * @internal
 */
export const tipVortices = (
  field: VaporFieldNodes,
  trails: Texture,
  point: Vector3Node,
  sides: readonly FloatNode[],
): Vector3Node => {
  const deficit = float(0).toVar();
  const outside = float(FAR).toVar();
  const step = float(FAR).toVar();

  const add = (which: "wing" | "second") => {
    const tip = tipNodes(field, which);

    // Only tips that fog pay for their trails: the same for every pixel, so
    // the branch costs nothing
    If(tip.bound.greaterThan(0), () => {
      for (const side of sides) {
        const part = tipSide({ field, trails, tip, side }, point).toVar();

        deficit.addAssign(part.x);
        step.assign(select(part.y.lessThan(outside), part.z, step));
        outside.assign(min(outside, part.y));
      }
    });
  };

  add("wing");
  add("second");

  return vec3(deficit, outside, step);
};
