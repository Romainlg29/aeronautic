import {
  type FloatNode,
  type Vector3Node,
  type SceneBackdrop,
  type Vector2Node,
  sceneColor,
} from "@aeronautic/core";
import {
  vec2,
  sin,
  cos,
  max,
  clamp,
  length,
  screenSize,
  screenUV,
} from "three/tsl";
import type { AfterburnerUniforms } from "../afterburnerUniforms";
import { plumeStation, plumeHalfWidth } from "../nodes/plumeShape";
import {
  type PlumeJetNodes,
  type PlumeProfileNodes,
  PLUME_EPSILON,
} from "../nodes/plumeTypes";
import { GAUSSIAN_DEPTH } from "./march";
import type { readJet } from "./varyings";

// The largest displacement the haze may make, in screen heights
// Past about this it stops reading as heat and starts reading as the aircraft
// coming apart, so it is clamped rather than trusted
const HAZE_LIMIT = 0.006;

type HazeBendInput = {
  width: FloatNode;
  point: Vector3Node;
  instance: PlumeJetNodes;
  time: FloatNode;
  profileNodes: PlumeProfileNodes;
};

/** How the hot gas bends what is behind it, from -1 to 1 on each axis. */
const hazeBend = ({
  width,
  point,
  instance,
  time,
  profileNodes,
}: HazeBendInput) => {
  const eddy = width.mul(0.5);

  const swimX = plumeStation(point.x, instance)
    .sub(time.mul(instance.velocity).mul(0.6))
    .div(
      eddy
        .mul(profileNodes.eddyStretch)
        .add(instance.velocity.mul(0.6).mul(profileNodes.shutterSeconds)),
    );

  const swimY = point.y.div(eddy);
  const swimZ = point.z.div(eddy);

  const phase = instance.seed;

  // Sines rather than value noise: a displacement of a lattice slides
  // whole cells rigidly and tears at the seams between them
  return vec2(
    sin(swimX.mul(1.7).add(swimY.mul(2.3)).add(phase)).add(
      sin(swimX.mul(3.9).sub(swimZ.mul(2.7)).add(phase.mul(1.7))).mul(0.5),
    ),
    cos(swimY.mul(2.1).sub(swimZ.mul(1.9)).add(phase)).add(
      cos(swimX.mul(3.1).add(swimY.mul(4.3)).add(phase.mul(2.3))).mul(0.5),
    ),
  ).div(3);
};

type AddHazeInput = {
  origin: Vector3Node;
  direction: Vector3Node;
  closest: FloatNode;
  instance: ReturnType<typeof readJet>;
  time: FloatNode;
  profileNodes: PlumeProfileNodes;
  column: FloatNode;
  uniforms: AfterburnerUniforms;
  backdrop: SceneBackdrop | undefined;
  out: Vector3Node;
  transmittance: Vector3Node;
  coverage: FloatNode;
};

/**
 * Heat haze: what is behind the plume, displaced by the hot gas in front of it.
 * @internal
 */
export const addHaze = ({
  origin,
  direction,
  closest,
  instance,
  time,
  profileNodes,
  column,
  uniforms,
  backdrop,
  out,
  transmittance,
  coverage,
}: AddHazeInput) => {
  const point = origin.add(direction.mul(closest));

  const width = max(plumeHalfWidth(point.x, instance), PLUME_EPSILON);

  const bend = hazeBend({ width, point, instance, time, profileNodes });

  // How much hot gas the ray crossed, against one diameter of the core
  const heat = clamp(column.div(width.mul(GAUSSIAN_DEPTH)), 0, 1);

  // Gladstone and Dale: the index of air departs from one in
  // proportion to its density, so thin air bends little however hot
  const metres = instance.refraction.mul(heat).mul(profileNodes.air.density);

  const offset = clamp(
    bend
      .mul(metres)
      .div(max(length(origin).mul(uniforms.screenScale), PLUME_EPSILON)),
    -HAZE_LIMIT,
    HAZE_LIMIT,
  );

  // A screen height is not a screen width
  const uvOffset = vec2(offset.x.mul(screenSize.y).div(screenSize.x), offset.y);

  const backdropAt = (uv: Vector2Node) =>
    backdrop ? backdrop.color.sample(uv).rgb : sceneColor().sample(uv).rgb;

  const behind = backdropAt(screenUV as unknown as Vector2Node);
  const displaced = backdropAt(
    screenUV.add(uvOffset) as unknown as Vector2Node,
  );

  out.addAssign(
    displaced.mul(transmittance).sub(behind.mul(coverage.oneMinus())),
  );
};
