import type { FloatNode, Vector2Node, Vector3Node } from "@aeronautic/core";
import {
  atan,
  clamp,
  dot,
  length,
  max,
  normalView,
  positionViewDirection,
  reflect,
  roughness,
  sqrt,
  vec2,
} from "three/tsl";

/** Three's own floor, under which its highlights vanish. */
const MINIMUM_ROUGHNESS = 0.045;

/** What a disc's radius, squared, adds to a highlight's width. Fitted. */
const DISC_SPREAD = 0.3;

/** A flame as a surface sees it: ways from the surface, in view space. */
export type SeenFlame = {
  /** To the middle of the line, moved to the engine the surface faces. */
  middle: Vector3Node;

  /** From there to the line's end. */
  half: Vector3Node;

  /** From between the engines to the one the surface faces. */
  side: Vector3Node;

  /** How much of the other engine the surface sees, 0 to 1. */
  farShare: FloatNode;

  radiusSquared: FloatNode;
};

/** A way, and how far it goes along the surface's normal. */
type Way = { way: Vector3Node; along: FloatNode };

const measured = (way: Vector3Node): Way => {
  const kept = way.toVar();

  return { way: kept, along: dot(kept, normalView).toVar() };
};

/** A dot product, with the normal's part of it as small as the surface is smooth. */
const lobeDot = (first: Way, second: Way, squash: FloatNode) =>
  dot(first.way, second.way)
    .sub(first.along.mul(second.along).mul(squash))
    .toVar();

/**
 * The mean of 1 / Q² for t from -1 to 1, Q = square t² + 2 cross t + rest, for
 * both engines at once.
 */
const meanAlong = (
  square: FloatNode,
  cross: Vector2Node,
  rest: Vector2Node,
): Vector2Node => {
  const crossSquared = cross.mul(cross).toVar();
  const apart = max(rest.mul(square).sub(crossSquared), 1e-20).toVar();
  const root = sqrt(apart).toVar();
  const ends = rest.add(square).pow2().sub(crossSquared.mul(4));
  const squares = crossSquared.negate().add(square.mul(square)).toVar();
  const angle = atan(
    root.mul(square).mul(2),
    apart.sub(squares),
  ) as unknown as Vector2Node;

  return squares
    .add(apart)
    .div(ends)
    .add(angle.mul(square).div(root.mul(2)))
    .div(apart.mul(2)) as unknown as Vector2Node;
};

/** Where on the line, -1 to 1, is nearest the ray the surface mirrors. */
const nearestTheRay = (
  middle: Vector3Node,
  half: Vector3Node,
  eye: Vector3Node,
) => {
  const ray = reflect(eye.negate(), normalView).toVar();
  const along = dot(ray, half).toVar();
  const offRay = dot(middle, half).sub(dot(ray, middle).mul(along));
  const square = dot(half, half).sub(along.mul(along));

  return clamp(offRay.negate().div(max(square, 1e-12)), -1, 1);
};

/**
 * What a glossy surface reflects of a flame: the point of the line it sees
 * brightest, and how much brighter the whole line is than that point alone.
 * See "A streak, not a spot" in docs/design/afterburner.md
 * @internal
 */
export const flameGlint = (
  flame: SeenFlame,
): { direction: Vector3Node; strength: FloatNode } => {
  const eye = positionViewDirection as unknown as Vector3Node;
  const alphaSquared = max(roughness, MINIMUM_ROUGHNESS).pow(4).toVar();
  const squash = alphaSquared.oneMinus().toVar();

  // In distances of its middle, so the numbers stay near one at any range
  const reach = max(length(flame.middle), 1e-3).toVar();
  const middle = flame.middle.div(reach).toVar();
  const half = flame.half.div(reach).toVar();

  // The way between eye and light, made a straight line of t: its distance
  // from the surface is measured from the point nearest the mirrored ray
  const guess = nearestTheRay(middle, half, eye).toVar();
  const guessed = middle.add(half.mul(guess)).toVar();
  const away = max(length(guessed), 1e-4).toVar();
  const slope = dot(guessed, half).div(away).toVar();
  const start = measured(middle.add(eye.mul(away.sub(guess.mul(slope)))));
  const step = measured(half.add(eye.mul(slope)));
  const square = max(lobeDot(step, step, squash), 1e-12).toVar();
  const cross = lobeDot(start, step, squash);

  const peak = clamp(cross.negate().div(square), -1, 1);
  const brightest = middle.add(half.mul(peak)).toVar();
  const distance = max(length(brightest), 1e-4).toVar();
  const between = measured(brightest.add(eye.mul(distance)));

  // The same line from each engine, in the same terms
  const side = flame.side.div(reach).toVar();
  const beside = measured(side.add(eye.mul(dot(guessed, side).div(away))));
  const engines = vec2(flame.farShare, flame.farShare.sub(2)).toVar();
  const softness = flame.radiusSquared.div(reach.mul(reach)).toVar();
  const spread = softness.mul(DISC_SPREAD).toVar();
  const rest = engines
    .mul(lobeDot(beside, beside, squash))
    .add(lobeDot(start, beside, squash).mul(2))
    .mul(engines)
    .add(lobeDot(start, start, squash).add(spread));
  const lines = meanAlong(
    square,
    engines
      .mul(lobeDot(beside, step, squash))
      .add(cross)
      .toVar(),
    rest.toVar(),
  );
  const line = dot(lines, vec2(0.5, flame.farShare.mul(0.5)));

  // Three divides by the point's own Q², which this puts back
  const point = lobeDot(between, between, squash);
  const width = alphaSquared.mul(between.along).mul(between.along);
  const strength = point
    .mul(point)
    .mul(line)
    .mul(spread.div(max(width, 1e-12)).add(1))
    .div(distance.mul(distance).add(softness).mul(reach.mul(reach)));

  return { direction: brightest.div(distance), strength };
};
