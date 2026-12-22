import type { Vector2Node, Vector3Node, FloatNode } from "@aeronautic/core";
import {
  max,
  min,
  pow,
  select,
  float,
  dot,
  sqrt,
  vec2,
  clamp,
  smoothstep,
  length,
  abs,
  mix,
} from "three/tsl";
import { PLUME_FIELD_EXTENT, PLUME_EDDY_REACH } from "../plumeProfile";
import { volumeWander } from "./noise";
import {
  type PlumeJetNodes,
  PLUME_EPSILON,
  type PlumeFrame,
  type PlumeContext,
  type PlumeOutlineNodes,
} from "./plumeTypes";

/**
 * The jet's half-width at one station. Mirrors `jetHalfWidth`.
 * @param x Metres downstream
 * @param jet The jet
 * @returns The half-width, in metres
 * @example
 * ```tsx
 * import { type PlumeJetNodes, plumeHalfWidth } from "@aeronautic/afterburner/nodes";
 * import { float } from "three/tsl";
 *
 * declare const jet: PlumeJetNodes;
 *
 * const halfWidth = plumeHalfWidth(float(4), jet);
 *
 * console.log(halfWidth);
 * ```
 */
export const plumeHalfWidth = (x: FloatNode, jet: PlumeJetNodes): FloatNode => {
  const station = max(x, 0);

  return jet.radius
    .add(jet.spreadNear.mul(min(station, jet.coreLength)))
    .add(jet.spreadFar.mul(max(station.sub(jet.coreLength), 0)));
};

/**
 * The centreline excess temperature, as a share of the exit's.
 * Mirrors `jetCentreline`: one in the core, x_c / x far past it.
 * @param x Metres downstream
 * @param jet The jet
 * @returns 0 to 1
 * @example
 * ```tsx
 * import { type PlumeJetNodes, plumeCentreline } from "@aeronautic/afterburner/nodes";
 * import { float } from "three/tsl";
 *
 * declare const jet: PlumeJetNodes;
 *
 * const exhaustShare = plumeCentreline(float(4), jet);
 *
 * console.log(exhaustShare);
 * ```
 */
export const plumeCentreline = (
  x: FloatNode,
  jet: PlumeJetNodes,
): FloatNode => {
  const ratio = max(x, 0).div(max(jet.coreLength, PLUME_EPSILON));
  const squared = ratio.mul(ratio);

  return pow(squared.mul(squared).add(1), -0.25);
};

/**
 * Where a station sits in the flow, in metres of travel at the exit velocity.
 *
 * The centreline velocity holds through the core and falls as x_c / x past it,
 * so advecting each station at its own speed shears the field a little more
 * every second. What convects rigidly is the travel time to a station, which
 * for that velocity is linear and then quadratic.
 * @param x Metres downstream
 * @param jet The jet
 * @returns The station, in metres
 * @example
 * ```tsx
 * import { type PlumeJetNodes, plumeStation } from "@aeronautic/afterburner/nodes";
 * import { float } from "three/tsl";
 *
 * declare const jet: PlumeJetNodes;
 *
 * const station = plumeStation(float(4), jet);
 *
 * console.log(station);
 * ```
 */
export const plumeStation = (x: FloatNode, jet: PlumeJetNodes): FloatNode => {
  const core = max(jet.coreLength, PLUME_EPSILON);
  const station = max(x, 0);

  return select(
    station.lessThan(core),
    station,
    core.add(station.mul(station).sub(core.mul(core)).div(core.mul(2))),
  );
};

/**
 * Where a ray enters and leaves the field's bounding cylinder.
 * @param ray Its origin, in the nozzle's frame, and its unit direction
 * @param radius The cylinder's radius
 * @param reach Its length, from the exit plane
 * @param far The furthest the ray may go, where the scene stops it
 * @returns x: entry distance, y: exit distance; empty when y <= x
 * @example
 * ```tsx
 * import { plumeSpan } from "@aeronautic/afterburner/nodes";
 * import { vec3, float } from "three/tsl";
 *
 * const span = plumeSpan(
 *   { origin: vec3(-5, 1, 0), direction: vec3(1, 0, 0) },
 *   float(2),
 *   float(12),
 *   float(1000),
 * );
 *
 * console.log(span.x, span.y);
 * ```
 */
export const plumeSpan = (
  { origin, direction }: { origin: Vector3Node; direction: Vector3Node },
  radius: FloatNode,
  reach: FloatNode,
  far: FloatNode,
): Vector2Node => {
  // Clip against the two end caps first
  // Which is also what throws away the half of the cylinder at x < 0
  const parallel = direction.x.abs().lessThan(PLUME_EPSILON);

  const capA = origin.x.negate().div(direction.x);
  const capB = reach.sub(origin.x).div(direction.x);

  const outsideCaps = origin.x.lessThan(0).or(origin.x.greaterThan(reach));

  const nearCaps = select(parallel, float(0), max(min(capA, capB), 0));
  const farCaps = select(
    parallel,
    select(outsideCaps, float(-1), far),
    min(far, max(capA, capB)),
  );

  // Then against the wall, which in the nozzle's own frame is y² + z² = r²
  const quadratic = dot(direction.yz, direction.yz);
  const linear = dot(origin.yz, direction.yz).mul(2);
  const constant = dot(origin.yz, origin.yz).sub(radius.mul(radius));

  const discriminant = linear.mul(linear).sub(quadratic.mul(constant).mul(4));
  const root = sqrt(max(discriminant, 0));

  // The ray runs straight down the axis
  // So it is inside for its whole length or outside for all of it
  const axial = quadratic.lessThan(PLUME_EPSILON);

  const nearT = select(
    axial,
    nearCaps,
    max(nearCaps, linear.negate().sub(root).div(quadratic.mul(2))),
  );

  const farT = select(
    axial,
    select(constant.greaterThan(0), float(-1), farCaps),
    select(
      discriminant.lessThan(0),
      float(-1),
      min(farCaps, linear.negate().add(root).div(quadratic.mul(2))),
    ),
  );

  return vec2(nearT, farT);
};

/**
 * The parameter along a ray where it passes closest to the plume's axis.
 * @param origin The ray's origin, in the nozzle's frame
 * @param direction Its direction, unit length
 * @param span Where it enters and leaves the plume
 * @returns The distance along the ray, held inside the span
 * @example
 * ```tsx
 * import { plumeClosest } from "@aeronautic/afterburner/nodes";
 * import { vec3, vec2 } from "three/tsl";
 *
 * const closest = plumeClosest(vec3(-5, 1, 0), vec3(1, 0, 0), vec2(0, 20));
 *
 * console.log(closest);
 * ```
 */
export const plumeClosest = (
  origin: Vector3Node,
  direction: Vector3Node,
  span: Vector2Node,
): FloatNode => {
  const lateral = dot(direction.yz, direction.yz);

  return select(
    lateral.greaterThan(PLUME_EPSILON),
    clamp(dot(origin.yz, direction.yz).negate().div(lateral), span.x, span.y),
    span.x.add(span.y).mul(0.5),
  );
};

/**
 * How long a structure is along the flow, in station metres, once the shutter
 * has streaked it.
 * @param size How long it is, in metres, with the shutter closed
 * @param frame Where it is
 * @param context The plume
 * @returns Its period in station coordinates
 * @internal
 */
export const streaked = (
  size: FloatNode,
  frame: PlumeFrame,
  context: PlumeContext,
): FloatNode => {
  const { jet, profile } = context;

  // Large structures convect at about 0.6 of the local centreline velocity
  const convective = frame.speed.mul(0.6);

  // A metre here is velocity / local speed metres of station
  return size
    .add(convective.mul(profile.shutterSeconds))
    .mul(jet.velocity)
    .div(max(frame.speed, PLUME_EPSILON));
};

/**
 * Work out what both the bound and the field need at one point.
 * @param point The point, in the nozzle's frame
 * @param context The plume
 * @returns The shared frame
 * @example
 * ```tsx
 * import { type PlumeContext, plumeFrame } from "@aeronautic/afterburner/nodes";
 * import { vec3 } from "three/tsl";
 *
 * declare const context: PlumeContext;
 *
 * const frame = plumeFrame(vec3(4, 0.2, 0), context);
 *
 * console.log(frame.radial, frame.halfWidth);
 * ```
 */
export const plumeFrame = (
  point: Vector3Node,
  context: PlumeContext,
): PlumeFrame => {
  const { jet, profile, time } = context;

  const x = point.x;

  const core = clamp(x.div(max(jet.coreLength, PLUME_EPSILON)), 0, 1).toVar();

  const halfWidth = plumeHalfWidth(x, jet).toVar();
  const centre = plumeCentreline(x, jet).toVar();
  const speed = jet.velocity.mul(centre).toVar();
  const station = plumeStation(x, jet).toVar();

  // Thin at the lip, the core's own radius by the time it closes
  const layer = max(
    halfWidth.sub(jet.radius.mul(core.oneMinus())),
    jet.radius.mul(0.02),
  ).toVar();

  const frameSoFar = {
    point,
    x,
    core,
    halfWidth,
    centre,
    speed,
    station,
    layer,
  } as unknown as PlumeFrame;

  // The far plume meanders as its large structures roll up, carried at their
  // convective speed. Rigid at the lip, free past a couple of core lengths
  const freedom = smoothstep(0, jet.coreLength.mul(2), x);

  const period = streaked(
    halfWidth.mul(profile.meanderScale),
    frameSoFar,
    context,
  );

  const phase = station.sub(time.mul(jet.velocity).mul(0.6)).div(period);

  // Both curves from one fetch of the noise volume
  const drift = volumeWander(phase, jet.seed)
    .sub(0.5)
    .mul(jet.meander.mul(halfWidth).mul(freedom).mul(2));

  const lateral = point.yz.sub(drift).toVar();
  const round = length(lateral).toVar();

  const measured = {
    ...frameSoFar,
    lateral,
    radial: round,
    spread: float(1),
  };

  return jet.outline
    ? { ...measured, ...plumeOutline(measured, jet.outline, jet) }
    : measured;
};

/**
 * How far out a point is against a nozzle's outline, and how far past that the
 * field may reach, the outline relaxing to round downstream.
 * @param frame The frame, measured round
 * @param outline The nozzle's outline
 * @param jet The jet
 * @returns The point's radius and the spread it allows
 * @example
 * ```tsx
 * import { type PlumeFrame, type PlumeOutlineNodes, type PlumeJetNodes, plumeOutline } from "@aeronautic/afterburner/nodes";
 *
 * declare const frame: PlumeFrame;
 * declare const outline: PlumeOutlineNodes;
 * declare const jet: PlumeJetNodes;
 *
 * const { radial } = plumeOutline(frame, outline, jet);
 *
 * console.log(radial);
 * ```
 */
export const plumeOutline = (
  frame: PlumeFrame,
  outline: PlumeOutlineNodes,
  jet: PlumeJetNodes,
): { radial: FloatNode; spread: FloatNode } => {
  const { lateral, radial: round, x } = frame;

  // Into the outline's own axes: u across its width, v up its height, both
  // turned by the roll about +X, the way the plume runs
  const [cos, sin] = [outline.roll.x, outline.roll.y];
  const acrossSlot = lateral.y.mul(cos).sub(lateral.x.mul(sin));
  const alongSlot = lateral.x.mul(cos).add(lateral.y.mul(sin));

  let shaped: FloatNode;

  if (outline.radius) {
    // Out to the outline that way is a nozzle radius
    const direction = vec2(acrossSlot, alongSlot).div(
      max(round, PLUME_EPSILON),
    );

    shaped = round.div(max(outline.radius(direction, frame), PLUME_EPSILON));
  } else {
    // The superellipse's own measure, in the round radii of its area. Taken
    // over the larger side, so a high exponent cannot overflow
    const stretch = sqrt(outline.aspect);
    const across = abs(acrossSlot).div(stretch);
    const up = abs(alongSlot).mul(stretch);
    const larger = max(max(across, up), PLUME_EPSILON);
    const exponentValue = outline.squareness;

    shaped = larger
      .mul(
        pow(
          pow(across.div(larger), exponentValue).add(
            pow(up.div(larger), exponentValue),
          ),
          float(1).div(exponentValue),
        ),
      )
      .div(outline.areaScale);
  }

  // The jet mixes round: as itself at the lip, a circle past its length
  const relaxed = smoothstep(
    0,
    max(outline.length.mul(jet.coreLength), PLUME_EPSILON),
    x,
  );

  // Every point the outline holds is within reach × radial of the axis, and a
  // circle's is within radial, so between the two is within the blend
  return {
    radial: mix(shaped, round, relaxed).toVar(),
    spread: float(1)
      .div(mix(float(1).div(max(outline.reach, 1)), float(1), relaxed))
      .toVar(),
  };
};

/**
 * A bound on the distance to anything in the field, in metres, negative inside.
 *
 * The profile is a Gaussian that never quite reaches zero, so "anything" is the
 * extent past which it is under half a percent of the axis, pushed out by as
 * far as an eddy may push it. A positive answer is a promise that the field is
 * empty for at least that far.
 * @param frame The shared frame at the point
 * @param context The plume
 * @returns The bound, in metres
 * @example
 * ```tsx
 * import { type PlumeContext, plumeBound, plumeFrame } from "@aeronautic/afterburner/nodes";
 * import { vec3 } from "three/tsl";
 *
 * declare const context: PlumeContext;
 *
 * const gap = plumeBound(plumeFrame(vec3(4, 3, 0), context), context);
 *
 * console.log(gap);
 * ```
 */
export const plumeBound = (
  frame: PlumeFrame,
  context: PlumeContext,
): FloatNode => {
  const { jet } = context;

  const capped = max(frame.point.x.negate(), frame.point.x.sub(jet.reach));

  const extent = frame.halfWidth
    .mul(PLUME_FIELD_EXTENT)
    .add(frame.layer.mul(max(jet.turbulence, 0)).mul(PLUME_EDDY_REACH));

  // Measured round: the outline is no distance, but it holds all of itself
  // within its spread of the axis
  return max(capped, length(frame.lateral).sub(extent.mul(frame.spread)));
};

// How far one curve of volumeWander strays from 0.5 at most, and so the
// meander's furthest reach in each axis as a share of its amplitude
const WANDER_REACH = 0.5 * (0.25 / 0.184);

/**
 * A looser bound than plumeBound, from the point alone: it allows for the
 * meander at its widest rather than measuring it, so it needs none of the
 * frame. Cheap enough to try first on every step of empty space.
 * @param point The point, in the nozzle's frame
 * @param context The plume
 * @returns The bound, in metres; positive means the field is empty that far
 * @example
 * ```tsx
 * import { type PlumeContext, plumeBoundCoarse } from "@aeronautic/afterburner/nodes";
 * import { vec3 } from "three/tsl";
 *
 * declare const context: PlumeContext;
 *
 * const gap = plumeBoundCoarse(vec3(4, 3, 0), context);
 *
 * console.log(gap);
 * ```
 */
export const plumeBoundCoarse = (
  point: Vector3Node,
  context: PlumeContext,
): FloatNode => {
  const { jet } = context;

  const x = point.x;

  const capped = max(x.negate(), x.sub(jet.reach));

  const halfWidth = plumeHalfWidth(x, jet);

  const core = clamp(x.div(max(jet.coreLength, PLUME_EPSILON)), 0, 1);

  const layer = max(
    halfWidth.sub(jet.radius.mul(core.oneMinus())),
    jet.radius.mul(0.02),
  );

  const extent = halfWidth
    .mul(PLUME_FIELD_EXTENT)
    .add(layer.mul(max(jet.turbulence, 0)).mul(PLUME_EDDY_REACH));

  // The outline holds all of itself within its reach of the axis
  const spread = jet.outline ? max(jet.outline.reach, 1) : float(1);

  // Both curves at their furthest at once, a diagonal
  const freedom = smoothstep(0, jet.coreLength.mul(2), x);

  const meander = jet.meander
    .mul(halfWidth)
    .mul(freedom)
    .mul(2 * WANDER_REACH * Math.SQRT2);

  return max(capped, length(point.yz).sub(extent.mul(spread)).sub(meander));
};
