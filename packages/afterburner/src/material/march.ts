import {
  max,
  length,
  min,
  select,
  int,
  float,
  abs,
  dot,
  sqrt,
  ceil,
  floor,
  screenCoordinate,
  fract,
  vec2,
} from "three/tsl";
import type { AfterburnerUniforms } from "../afterburnerUniforms";
import {
  type Vector3Node,
  type FloatNode,
  type BooleanNode,
  type Vector4Node,
  type Vector2Node,
  hashCell,
} from "@aeronautic/core";
import { plumeHalfWidth, plumeClosest } from "../nodes/plumeShape";
import {
  type PlumeJetNodes,
  PLUME_EPSILON,
  type PlumeProfileNodes,
} from "../nodes/plumeTypes";
import type { readJet } from "./varyings";

// The equivalent depth of a Gaussian profile, in half-widths: what one sample
// through its middle stands in for, ∫ 2^-(r/r½)² dr over r½
/** @internal */
export const GAUSSIAN_DEPTH = 2.13;

// Samples per shock cell along the axis, inside the train: enough that a cell
// is never stepped over, whatever the step budget the view leaves
const SAMPLES_PER_CELL = 5;

// And across the core, for the lozenge's taper
const SAMPLES_ACROSS_CORE = 4;

// The most the train may add, in near budgets. Only rays near the axis come
// close, and a ray down it crosses every cell, so it is given room for them
const FINE_STEP_CAP = 2;

// How far past the first disk the train is marched finely, in shock lengths:
// its swing has fallen to a twentieth by then
const SHOCK_TRAIN_LENGTHS = 3;

type CoarseMarchInput = {
  direction: Vector3Node;
  origin: Vector3Node;
  closest: FloatNode;
  instance: PlumeJetNodes;
  crossed: FloatNode;
  farTier: BooleanNode;
  nearTier: BooleanNode;
  uniforms: AfterburnerUniforms;
  vOuter: Vector4Node;
};

/** How many steps the ray is marched in, and how long each is. */
const coarseMarch = ({
  direction,
  origin,
  closest,
  instance,
  crossed,
  farTier,
  nearTier,
  uniforms,
  vOuter,
}: CoarseMarchInput) => {
  const lateral = max(length(direction.yz), PLUME_EPSILON);

  // The far tier is one sample through the thickest part, standing in for
  // the whole span: a Gaussian's equivalent depth, crossed obliquely
  const farDepth = min(
    plumeHalfWidth(origin.x.add(direction.x.mul(closest)), instance)
      .mul(GAUSSIAN_DEPTH)
      .div(lateral),
    crossed,
  );

  const steps = select(
    farTier,
    int(1),
    select(
      nearTier,
      int(
        max(float(uniforms.nearSteps).mul(vOuter.z), float(uniforms.midSteps)),
      ),
      uniforms.midSteps,
    ),
  );

  const stride = select(farTier, farDepth, crossed.div(float(steps))).toVar();

  return { stride, steps };
};

type ShockTrainSpanInput = {
  instance: PlumeJetNodes;
  direction: Vector3Node;
  vOutlineFit: Vector3Node;
  origin: Vector3Node;
  span: Vector2Node;
};

// The cells live in the inviscid core, inside the nozzle's radius, and the hull
// is many times wider. Only the stretch of ray inside a cylinder about the
// axis, as far as the meander may carry it, is in the train

/** Where the ray enters and leaves the shock train. */
const shockTrainSpan = ({
  instance,
  direction,
  vOutlineFit,
  origin,
  span,
}: ShockTrainSpanInput) => {
  const spacing = max(instance.shockSpacing, PLUME_EPSILON);
  const axial = abs(direction.x);

  const trainEnd = min(
    instance.reach,
    instance.firstDisk
      .add(1)
      .mul(spacing)
      .add(instance.shockLength.mul(SHOCK_TRAIN_LENGTHS)),
  );

  const cylinder = instance.radius
    .mul(1.05)
    .mul(vOutlineFit.y)
    .add(instance.meander.mul(plumeHalfWidth(trainEnd, instance)));

  const across = origin.yz;
  const quadratic = max(dot(direction.yz, direction.yz), PLUME_EPSILON);
  const linear = dot(across, direction.yz);
  const constant = dot(across, across).sub(cylinder.mul(cylinder));
  const discriminant = linear.mul(linear).sub(quadratic.mul(constant));
  const root = sqrt(max(discriminant, 0));

  // Down the axis, x bounds it; across it, the cylinder does
  const alongX = select(
    axial.greaterThan(PLUME_EPSILON),
    direction.x,
    PLUME_EPSILON,
  );
  const capEntry = float(0).sub(origin.x).div(alongX);
  const capExit = trainEnd.sub(origin.x).div(alongX);

  const trainEntry = max(
    max(span.x, linear.negate().sub(root).div(quadratic)),
    min(capEntry, capExit),
  ).toVar();
  const trainExit = min(
    min(span.y, linear.negate().add(root).div(quadratic)),
    max(capEntry, capExit),
  ).toVar();

  const trainLength = select(
    discriminant.greaterThan(0),
    max(trainExit.sub(trainEntry), 0),
    float(0),
  );

  return { trainEntry, trainExit, trainLength, cylinder, spacing, axial };
};

type FineMarchInput = ShockTrainSpanInput & {
  farTier: BooleanNode;
  uniforms: AfterburnerUniforms;
  stride: FloatNode;
};

/** The stretch of ray inside the shock train, and the steps it is marched in. */
const fineMarch = (input: FineMarchInput) => {
  const { farTier, uniforms, stride } = input;
  const train = shockTrainSpan(input);
  const { trainEntry, trainExit, trainLength, axial } = train;

  // Enough samples along the axis for every cell, and across the core for
  // its lozenge, held to twice the near budget so a ray down the axis stays bounded
  const fineSteps = select(
    farTier,
    float(0),
    min(
      ceil(
        max(
          trainLength.mul(axial).div(train.spacing).mul(SAMPLES_PER_CELL),
          trainLength.div(train.cylinder).mul(SAMPLES_ACROSS_CORE * 0.5),
        ),
      ),
      float(uniforms.nearSteps).mul(FINE_STEP_CAP),
    ),
  ).toVar();

  const hasFine = fineSteps.greaterThan(0);

  const fineStride = min(stride, trainLength.div(max(fineSteps, 1))).toVar();

  return { fineSteps, trainEntry, fineStride, hasFine, trainExit, axial };
};

type EntryJitterInput = {
  origin: Vector3Node;
  direction: Vector3Node;
  span: Vector2Node;
  profileNodes: PlumeProfileNodes;
};

/** A per ray offset, so the steps do not band. */
const entryJitter = ({
  origin,
  direction,
  span,
  profileNodes,
}: EntryJitterInput) => {
  const entryCell = floor(
    origin.add(direction.mul(span.x)).mul(profileNodes.ditherScale),
  );

  const pixel = screenCoordinate.xy;

  const interleaved = fract(
    fract(dot(pixel, vec2(0.06711056, 0.00583715))).mul(52.9829189),
  );

  return fract(hashCell(entryCell).add(interleaved));
};

type PlanMarchInput = {
  origin: Vector3Node;
  direction: Vector3Node;
  span: Vector2Node;
  instance: ReturnType<typeof readJet>;
  crossed: FloatNode;
  farTier: BooleanNode;
  nearTier: BooleanNode;
  uniforms: AfterburnerUniforms;
  vOuter: Vector4Node;
  vOutlineFit: Vector3Node;
  profileNodes: PlumeProfileNodes;
};

/**
 * How the ray is marched: how many steps, how long, and where they start.
 * @internal
 */
export const planMarch = (input: PlanMarchInput) => {
  const { origin, direction, span, instance, farTier } = input;
  const closest = plumeClosest(origin, direction, span).toVar();

  // How far across the axis the ray runs, per metre along it
  const { stride, steps } = coarseMarch({ ...input, closest });

  // A shock cell is finer than the budget's stride, and would be hit or missed by
  // where the camera stands. So the ray inside the train is marched at a set
  // number of samples per cell, tied to the plume and not to the view
  const { fineSteps, trainEntry, fineStride, hasFine, trainExit, axial } =
    fineMarch({ ...input, stride });

  // One more for the step cut short at the train's start
  const budgetSteps = steps.add(int(fineSteps)).add(2);

  // A per ray offset so the steps do not band: seeded in cells of the plume's own
  // frame, so it holds still as the camera moves, and split per pixel, or
  // neighbouring pixels march in lockstep and ripple
  const jitter = entryJitter(input);

  // Where the fine march starts, dithered by the same offset
  const fineStart = trainEntry.add(jitter.mul(fineStride)).toVar();

  const firstStride = select(
    hasFine.and(trainEntry.lessThanEqual(span.x)),
    fineStride,
    stride,
  );

  const travelled = select(
    farTier,
    closest,
    span.x.add(jitter.mul(firstStride)),
  ).toVar();

  // The eddies are the dear part of a sample: only near, and only if any
  const turbulent = input.nearTier.and(instance.turbulence.greaterThan(0));

  return {
    budgetSteps,
    travelled,
    hasFine,
    fineStart,
    trainExit,
    fineStride,
    stride,
    axial,
    turbulent,
    closest,
  };
};
