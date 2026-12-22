import type { Vector4Node, Vector3Node, FloatNode } from "@aeronautic/core";
import {
  cross,
  attribute,
  select,
  float,
  clamp,
  length,
  vec3,
  max,
  sqrt,
  positionGeometry,
  mix,
  highpModelViewMatrix,
  vec4,
  cameraProjectionMatrix,
  transpose,
} from "three/tsl";
import type { AFTERBURNER_ATTRIBUTES } from "../afterburnerAttributes";
import type { AfterburnerUniforms } from "../afterburnerUniforms";
import type { plumeJet } from "../nodes/plumeJet";

// How much of the screen a near plume may cover, in screen heights squared,
// before its steps are shared out over the area. A frame filled by one plume
// marches about as many samples as one this big
const PLUME_STEP_AREA = 0.3;

/**
 * Rotate a vector by a unit quaternion.
 * @param quaternion The quaternion
 * @param vector The vector
 * @returns The vector, rotated
 * @internal
 */
export const rotate = (
  quaternion: Vector4Node,
  vector: Vector3Node,
): Vector3Node => {
  const axis = quaternion.xyz;

  return vector.add(
    cross(axis, cross(axis, vector).add(vector.mul(quaternion.w))).mul(2),
  );
};

/**
 * The instance, straight off the geometry.
 * @internal
 */
export const readInstance = (names: typeof AFTERBURNER_ATTRIBUTES) => {
  const place = attribute(names.place, "vec4") as unknown as Vector4Node;
  const rotation = attribute(names.rotation, "vec4") as unknown as Vector4Node;
  const shape = attribute(names.shape, "vec4") as unknown as Vector4Node;
  const thermo = attribute(names.thermo, "vec4") as unknown as Vector4Node;
  const optics = attribute(names.optics, "vec4") as unknown as Vector4Node;
  const band = attribute(names.band, "vec4") as unknown as Vector4Node;
  const motion = attribute(names.motion, "vec4") as unknown as Vector4Node;
  const outline = attribute(names.outline, "vec4") as unknown as Vector4Node;
  const outlineFit = attribute(
    names.outlineFit,
    "vec4",
  ) as unknown as Vector4Node;

  return {
    outlineFit,
    place,
    shape,
    thermo,
    optics,
    motion,
    rotation,
    band,
    outline,
  };
};

/**
 * Which tier a plume is drawn at: 0 near, 1 mid, 2 far.
 * @internal
 */
export const pickTier = (
  distanceMeters: FloatNode,
  uniforms: AfterburnerUniforms,
) => {
  return select(
    distanceMeters.greaterThan(uniforms.cheapDistance),
    float(2),
    select(
      distanceMeters.greaterThan(uniforms.detailDistance),
      float(1),
      float(0),
    ),
  );
};

type ShareStepsInput = {
  cameraFromNozzle: Vector3Node;
  jet: ReturnType<typeof plumeJet>;
  uniforms: AfterburnerUniforms;
};

/** The share of the near steps a plume gets, by how much of the screen it covers. */
const shareSteps = ({ cameraFromNozzle, jet, uniforms }: ShareStepsInput) => {
  const alongAxis = clamp(cameraFromNozzle.x, 0, jet.reach);

  const nearest = length(
    vec3(cameraFromNozzle.x.sub(alongAxis), cameraFromNozzle.yz),
  );

  const viewHeight = max(nearest, 1e-3).mul(uniforms.screenScale);

  const covered = jet.reach
    .mul(jet.outerNear.add(jet.outerFar))
    .div(viewHeight.mul(viewHeight));

  return clamp(sqrt(float(PLUME_STEP_AREA).div(max(covered, 1e-6))), 0, 1);
};

type PlaceHullInput = {
  jet: ReturnType<typeof plumeJet>;
  outerNear: FloatNode;
  outerFar: FloatNode;
  exit: Vector3Node;
  rotation: Vector4Node;
  shape: Vector4Node;
  distanceMeters: FloatNode;
  uniforms: AfterburnerUniforms;
};

/** The unit hull opened to the plume's extent, and its place on screen. */
const placeHull = ({
  jet,
  outerNear,
  outerFar,
  exit,
  rotation,
  shape,
  distanceMeters,
  uniforms,
}: PlaceHullInput) => {
  const local = vec3(
    positionGeometry.x.mul(jet.reach),
    positionGeometry.yz.mul(mix(outerNear, outerFar, positionGeometry.x)),
  ) as unknown as Vector3Node;

  const view = exit.add(
    highpModelViewMatrix.mul(vec4(rotate(rotation, local), 0)).xyz,
  );

  // Not drawn: an engine with no nozzle, or one too small on screen
  // Collapsed outside the clip volume, an instance not being droppable
  const culled = shape.x
    .lessThanEqual(0)
    .or(jet.reach.lessThan(distanceMeters.mul(uniforms.minScreenSpan)));

  const vertex = select(
    culled,
    vec4(2, 2, 2, 1),
    cameraProjectionMatrix.mul(vec4(view, 1)),
  );

  return { local, view, vertex };
};

type ReadEngineInput = {
  shape: Vector4Node;
  thermo: Vector4Node;
  optics: Vector4Node;
  motion: Vector4Node;
  place: Vector4Node;
};

/**
 * The engine's params, as the instance carries them.
 * @internal
 */
export const readEngine = ({
  shape,
  thermo,
  optics,
  motion,
  place,
}: ReadEngineInput) => {
  return {
    nozzleRadius: shape.x,
    exitMach: shape.y,
    pressureRatio: shape.z,
    exitTemperature: thermo.x,
    dryTemperature: thermo.y,
    gamma: thermo.z,
    molarMass: thermo.w,
    soot: optics.x,
    sootSurvival: optics.y,
    particles: optics.z,
    afterburning: motion.w,
    turbulence: motion.x,
    meander: motion.y,
    throttle: place.w,
  };
};

type PlacePlumeInput = {
  rotation: Vector4Node;
  exit: Vector3Node;
  jet: ReturnType<typeof plumeJet>;
  uniforms: AfterburnerUniforms;
  reach: FloatNode;
  shape: Vector4Node;
  distanceMeters: FloatNode;
};

/**
 * The camera in the nozzle's frame, and the hull the plume is drawn in.
 * @internal
 */
export const placePlume = ({
  rotation,
  exit,
  jet,
  uniforms,
  reach,
  shape,
  distanceMeters,
}: PlacePlumeInput) => {
  const inverse = vec4(rotation.xyz.negate(), rotation.w);

  const cameraFromNozzle = rotate(
    inverse,
    transpose(highpModelViewMatrix).mul(vec4(exit.negate(), 0))
      .xyz as unknown as Vector3Node,
  );

  // The steps are shared out by the area the plume covers, so a frame costs about
  // the same however close the camera comes. Measured from the nearest point of
  // the axis: a camera in a long plume's tail is far from the nozzle
  const budget = shareSteps({ cameraFromNozzle, jet, uniforms });

  // The hull is a unit across. Its rings open to the field's extent at each end:
  // the half-width is convex, so the straight line between the two bounds it
  const outerNear = jet.outerNear.mul(reach);
  const outerFar = jet.outerFar.mul(reach);

  const { local, view, vertex } = placeHull({
    jet,
    outerNear,
    outerFar,
    exit,
    rotation,
    shape,
    distanceMeters,
    uniforms,
  });

  return { cameraFromNozzle, local, view, outerFar, budget, inverse, vertex };
};
