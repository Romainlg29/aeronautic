import {
  cameraProjectionMatrix,
  clamp,
  dot,
  max,
  min,
  normalize,
  positionGeometry,
  screenUV,
  varying,
  vec3,
  vec4,
} from "three/tsl";
import type { FloatNode, Vector3Node, Vector4Node } from "./nodeTypes";
import { sceneViewZ } from "./scene";
import { errorFunction } from "./scattering";
import type { SceneBackdrop } from "./volumePass";

// A soft ball, denser to its middle as a Gaussian, met by a ray in closed form
// See docs/design/core.md, "Puffs and lines"

/**
 * Where the camera's ray meets a puff.
 * @internal
 */
export type GaussianPuff = {
  /** The corner of its square, for the material's `vertexNode` */
  position: Vector4Node;

  /** Which way the ray goes, in the camera's view */
  direction: Vector3Node;

  /** How far along the ray it is nearest the puff's middle, metres */
  closest: FloatNode;

  /** From the middle to the ray there, in the puff's σ, and its square */
  miss: Vector3Node;
  missSquare: FloatNode;

  /** The puff's σ, metres */
  sigma: FloatNode;

  /** How much of it is in front of the scene and of the camera, 0 to 1 */
  shown: FloatNode;
};

type GaussianPuffOptions = {
  /** Its middle, in the camera's view */
  center: Vector3Node;

  /** Its σ, metres */
  sigma: FloatNode;

  /** How far out its square is drawn, in σ */
  reachSigmas: number;

  /** The opaque scene, when drawn in core's volume pass */
  backdrop?: SceneBackdrop;
};

/**
 * Draw a Gaussian ball on a `puff` quad from `createQuadGeometry`.
 * @param options Where it is, and how big
 * @returns The corner, and what each pixel's ray meets
 * @internal
 */
export const gaussianPuff = ({
  center,
  sigma: given,
  reachSigmas,
  backdrop,
}: GaussianPuffOptions): GaussianPuff => {
  // Wider off the picture's middle, where a ball is seen at a slant
  const slant = min(center.length().div(max(center.z.negate(), 1e-3)), 2);
  const corner = center.add(
    vec3(positionGeometry.xy.mul(given.mul(reachSigmas).mul(slant)), 0),
  );
  const view = varying(corner) as unknown as Vector3Node;
  const middle = varying(center) as unknown as Vector3Node;
  const sigma = varying(given) as unknown as FloatNode;

  const direction = normalize(view);
  const closest = dot(direction, middle);
  const miss = direction.mul(closest).sub(middle).div(sigma);

  // Along the ray, not along the view: the depth is the latter
  const wall = sceneViewZ(backdrop?.depth.sample(screenUV) as never)
    .negate()
    .div(max(direction.z.negate(), 1e-6));

  // Held in reach: `exp` of a large number is not one on some GPUs
  const before = (meters: FloatNode) =>
    errorFunction(
      clamp(meters.div(sigma.mul(Math.SQRT2)), -5, 5) as unknown as FloatNode,
    );
  const shown = max(
    before(wall.sub(closest) as FloatNode)
      .add(before(closest as unknown as FloatNode))
      .mul(0.5),
    0,
  );

  return {
    position: cameraProjectionMatrix.mul(
      vec4(corner, 1),
    ) as unknown as Vector4Node,
    direction: direction as unknown as Vector3Node,
    closest: closest as unknown as FloatNode,
    miss: miss as unknown as Vector3Node,
    missSquare: dot(miss, miss) as unknown as FloatNode,
    sigma,
    shown: shown as unknown as FloatNode,
  };
};
