import type { Camera } from "three";
import {
  Fn,
  If,
  abs,
  dot,
  exp2,
  float,
  floor,
  fract,
  int,
  logarithmicDepthToViewZ,
  max,
  perspectiveDepthToViewZ,
  screenUV,
  textureSize,
  uniform,
  vec2,
  vec4,
} from "three/tsl";
import type { Node, TextureNode } from "three/webgpu";
import type { FloatNode, Vector2Node, Vector4Node } from "../nodeTypes";
import type { SceneBackdrop } from "../volumePass";

/**
 * How far a reduced texel's scene may sit from the pixel's, as a share of its
 * own depth, before it stops lending the pixel its volume
 */
const DEPTH_TOLERANCE = 0.03;

/** The sixteen texels round a pixel, four by four */
const TEXELS = Array.from({ length: 16 }, (_unused, index) => ({
  column: index % 4,
  row: Math.floor(index / 4),
}));

/** Four looks, each halfway between four texels, take in all sixteen */
const LOOKS = [
  [0, 0],
  [2, 0],
  [0, 2],
  [2, 2],
] as const;

/**
 * View space depth from a depth buffer value.
 * @param depth The stored depth
 * @param near The camera's near plane
 * @param far The camera's far plane
 * @returns View space z, negative in front of the camera
 */
const viewZ = (depth: FloatNode, near: FloatNode, far: FloatNode): FloatNode =>
  (
    Fn((builder: { renderer: { logarithmicDepthBuffer: boolean } }) =>
      builder.renderer.logarithmicDepthBuffer
        ? logarithmicDepthToViewZ(depth, near, far)
        : perspectiveDepthToViewZ(depth, near, far),
    ) as unknown as () => FloatNode
  )();

/** A camera's plane, read every render: the composite has a camera of its own */
const plane = (camera: Camera, which: "near" | "far"): FloatNode =>
  uniform(0).onRenderUpdate(
    () => (camera as Camera & { near: number; far: number })[which],
  ) as unknown as FloatNode;

/** The texels round the pixel being drawn */
type Texels = {
  size: Vector2Node;

  /** The one below and left of the middle four */
  base: Vector2Node;

  /** How far the pixel sits between the middle four */
  between: Vector2Node;
};

const readTexels = (volumes: TextureNode): Texels => {
  const size = vec2(
    textureSize(volumes, int(0)) as unknown as Node<"ivec2">,
  ) as unknown as Vector2Node;
  const at = screenUV.mul(size).sub(0.5);

  return {
    size,
    base: floor(at) as unknown as Vector2Node,
    between: fract(at) as unknown as Vector2Node,
  };
};

/** A texel's uv, so many from the base one */
const texelUv = (
  { base, size }: Texels,
  column: number,
  row: number,
): Vector2Node =>
  base.add(vec2(column, row)).div(size).clamp(0, 1) as unknown as Vector2Node;

/** How much a column or a row lends: a box three texels wide */
const boxShare = (index: number, offset: FloatNode): FloatNode => {
  if (index === 0) return offset.oneMinus();

  return index === 3 ? offset : float(1);
};

/**
 * Bring the volumes up to full resolution. The marches are dithered so any
 * three by three texels hold about every offset once: a box that wide evens
 * it out. Each pixel takes only from texels whose scene is at its own depth.
 */
const upsample = (
  volumes: TextureNode,
  sceneZ: (uv: Vector2Node) => FloatNode,
): Vector4Node => {
  const texels = readTexels(volumes);
  const sum = vec4(0).toVar();
  const total = float(0).toVar();

  // Most of a frame has no volume near it, which four looks tell
  const nearBy = vec4(0).toVar();

  for (const [column, row] of LOOKS) {
    nearBy.addAssign(
      volumes.sample(texelUv(texels, column, row)).level(float(0)),
    );
  }

  If(dot(nearBy, vec4(1)).greaterThan(0), () => {
    const own = sceneZ(screenUV as unknown as Vector2Node);

    for (const { column, row } of TEXELS) {
      const uv = texelUv(texels, column - 0.5, row - 0.5);
      const box = boxShare(column, texels.between.x).mul(
        boxShare(row, texels.between.y),
      );
      const apart = abs(sceneZ(uv).sub(own)).div(
        max(abs(own), 1e-3).mul(DEPTH_TOLERANCE),
      );

      // A little of every texel, so a pixel none of them matches has one
      const weight = box.mul(exp2(apart.mul(apart).negate()).add(1e-4));

      sum.addAssign(volumes.sample(uv).level(float(0)).mul(weight));
      total.addAssign(weight);
    }
  });

  return sum.div(max(total, 1e-6)) as unknown as Vector4Node;
};

/**
 * Lay the volumes over the scene, brought up to its resolution.
 * @param backdrop The scene
 * @param volumes The volumes, premultiplied
 * @param camera The camera both were drawn with
 * @returns The frame
 * @internal
 */
export const compositeVolumes = (
  { color, depth }: SceneBackdrop,
  volumes: TextureNode,
  camera: Camera,
): Vector4Node => {
  const near = plane(camera, "near");
  const far = plane(camera, "far");
  const sceneZ = (uv: Vector2Node): FloatNode =>
    viewZ(depth.sample(uv).x as unknown as FloatNode, near, far);

  return Fn(() => {
    // First, so the backdrop is drawn before the volumes that read it
    const behind = color.sample(screenUV).toVar();
    const volume = upsample(volumes, sceneZ);

    // Premultiplied over: the scene, less what the volumes cover, and theirs
    // The alpha too, or a volume over a transparent background is not seen
    const through = volume.a.oneMinus();

    return vec4(
      behind.rgb.mul(through).add(volume.rgb),
      behind.a.mul(through).add(volume.a),
    );
  })() as unknown as Vector4Node;
};
