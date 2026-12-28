import type { ArrayCamera, Camera, Material } from "three";
import { cameraFar, Fn } from "three/tsl";
import type { TextureNode } from "three/webgpu";
import type { FloatNode } from "./nodeTypes";
import { sceneViewZ } from "./scene";
import type { SceneBackdrop } from "./volumePass";

// Drawn in a headset, both eyes in one render
// See docs/design/core.md, "In a headset"

/**
 * Whether a camera is a headset's: one for each eye, drawn in one render. It
 * has none before its first pose.
 * @param camera The camera it is drawn from
 * @returns Whether it is
 * @hot
 * @internal
 */
export const isHeadset = (camera: Camera): boolean =>
  "isArrayCamera" in camera && (camera as ArrayCamera).cameras.length > 0;

/**
 * Where the opaque scene stops a ray, as `sceneViewZ`. In a headset the depth
 * is not read, and nothing does: `testHeadsetDepth` hides it instead.
 * @param depth A depth drawn in a pass of its own, sampled at the pixel
 * @returns The view space depth
 * @internal
 */
export const wallViewZ = (depth?: TextureNode): FloatNode =>
  (
    Fn(({ camera }: { camera: Camera }) =>
      depth || !isHeadset(camera) ? sceneViewZ(depth) : cameraFar.negate(),
    ) as unknown as () => FloatNode
  )();

/**
 * Have the depth test hide what `wallViewZ` cannot in a headset. Called just
 * before each draw, as one material draws the page and the headset.
 * @param material The material
 * @param camera The camera it is drawn from
 * @param backdrop The opaque scene, if drawn in a pass of its own
 * @hot
 * @internal
 */
export const testHeadsetDepth = (
  material: Material,
  camera: Camera,
  backdrop?: SceneBackdrop,
) => {
  material.depthTest = !backdrop && isHeadset(camera);
};
