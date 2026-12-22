import {
  sceneViewZ,
  type FloatNode,
  type SceneBackdrop,
  type Vector3Node,
} from "@aeronautic/core";
import {
  Discard,
  If,
  dot,
  float,
  fract,
  max,
  min,
  screenCoordinate,
  screenUV,
  select,
  vec2,
  vec3,
} from "three/tsl";
import { vaporSpans, type VaporSpans } from "../nodes/spans";
import type { VaporMaterialNodes } from "./materialNodes";

/**
 * One pixel's ray through the vapour, metres in the canonical frame.
 * @internal
 */
export type ViewRay = {
  direction: Vector3Node;

  /** View depth per metre along it */
  depthPerMeter: FloatNode;

  /** Where the box or the opaque scene ends it */
  leave: FloatNode;

  /** Where along it anything can fog */
  first: FloatNode;
  last: FloatNode;
  spans: VaporSpans;

  /** The pixel's own offset, 0 to 1, so the steps do not band */
  jitter: FloatNode;
};

/** Where the ray enters and leaves the box: a slab test */
const boxSpan = (
  { boxMin, boxMax, camera }: VaporMaterialNodes,
  direction: Vector3Node,
): { enter: FloatNode; leave: FloatNode } => {
  const safe = (component: FloatNode) =>
    select(component.abs().lessThan(1e-6), float(1e-6), component);
  const inverse = vec3(1).div(
    vec3(safe(direction.x), safe(direction.y), safe(direction.z)),
  );
  const low = boxMin.sub(camera).mul(inverse);
  const high = boxMax.sub(camera).mul(inverse);
  const near = min(low, high);
  const far = max(low, high);

  return {
    enter: max(max(max(near.x, near.y), near.z), 0),
    leave: min(min(far.x, far.y), far.z),
  };
};

/**
 * Read this pixel's ray, and drop the pixel if nothing along it can fog.
 * @param nodes The material's uniforms
 * @param local The box's surface here, in the canonical frame
 * @param view And in view space
 * @param backdrop The opaque scene, if it was drawn apart
 * @returns The ray
 * @internal
 */
export const readViewRay = (
  nodes: VaporMaterialNodes,
  local: Vector3Node,
  view: Vector3Node,
  backdrop?: SceneBackdrop,
): ViewRay => {
  const { camera } = nodes;
  const ray = local.sub(camera);
  const direction = ray.div(ray.length()).toVar();

  // Where the opaque scene is along this ray, in metres: view space and the
  // canonical frame differ by a rotation only
  const depthPerMeter = max(view.normalize().z.negate(), 1e-6);
  const scene = sceneViewZ(backdrop?.depth.sample(screenUV))
    .negate()
    .div(depthPerMeter);
  const box = boxSpan(nodes, direction);
  const leave = min(box.leave, scene);

  If(leave.lessThanEqual(box.enter), () => {
    Discard();
  });

  const jitter = fract(
    fract(dot(screenCoordinate.xy, vec2(0.06711056, 0.00583715))).mul(
      52.9829189,
    ),
  );

  // Where along the ray each part can fog at all: what the march skips to,
  // and most of the box's pixels cross none
  const spans = vaporSpans(nodes.bounds, camera, direction);
  const last = min(leave, spans.leave).toVar();
  const first = max(box.enter, spans.enter).toVar();

  If(last.lessThanEqual(first), () => {
    Discard();
  });

  return { direction, depthPerMeter, leave, first, last, spans, jitter };
};
