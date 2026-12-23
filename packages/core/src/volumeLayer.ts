import { DepthTexture, Texture, type Camera, type Object3D } from "three";
import { pass, texture } from "three/tsl";
import type { TextureNode } from "three/webgpu";
import type { Vector4Node } from "./nodeTypes";
import { compositeVolumes } from "./volume/compositeVolumes";
import {
  createVolumeScene,
  type SceneBackdrop,
  type VolumePassOptions,
  type VolumeTarget,
} from "./volumePass";

/**
 * How `createVolumeLayer` draws the volumes.
 */
export type VolumeLayerOptions = Pick<VolumePassOptions, "resolutionScale">;

/**
 * The volumes in a pass of their own, for a pipeline that draws the scene.
 */
export type VolumeLayer = VolumeTarget & {
  /**
   * Lay the volumes over a frame. Call it each time the pipeline is built: the
   * effects then read the new frame, and none of their shaders is compiled
   * again
   * @param drawn The frame so far, as a texture, and the opaque scene's depth
   * @returns The frame with the volumes on it
   */
  composite: (drawn: SceneBackdrop) => Vector4Node;
};

/**
 * Draw raymarched volumes over a frame that another render pipeline makes: a
 * globe's, an engine's, anything that has the scene's colour and depth and
 * lets a step be put among its own.
 *
 * `createVolumePass` draws the scene itself. This draws only the volumes, at a
 * lower resolution, and `composite` is the step to put in the pipeline: after
 * the haze and the sky, before the bloom.
 * @param scene The scene, for its fog
 * @param camera The camera it is drawn with
 * @param options How finely to draw the volumes
 * @returns The volumes' scene and pass, and the step that lays them on a frame
 * @example
 * ```tsx
 * import { createVolumeLayer } from "@aeronautic/core";
 * import { convertToTexture, pass } from "three/tsl";
 * import { type TextureNode, RenderPipeline } from "three/webgpu";
 * import type { WebGPURenderer } from "three/webgpu";
 * import { PerspectiveCamera, Scene } from "three";
 *
 * declare const renderer: WebGPURenderer;
 *
 * const scene = new Scene();
 * const camera = new PerspectiveCamera();
 * const scenePass = pass(scene, camera);
 * const layer = createVolumeLayer(scene, camera);
 *
 * const graded = scenePass.getTextureNode("output").mul(0.8);
 *
 * new RenderPipeline(renderer).outputNode = layer.composite({
 *   color: convertToTexture(graded) as unknown as TextureNode,
 *   depth: scenePass.getTextureNode("depth") as unknown as TextureNode,
 * });
 * ```
 */
export const createVolumeLayer = (
  scene: Object3D,
  camera: Camera,
  { resolutionScale = 0.5 }: VolumeLayerOptions = {},
): VolumeLayer => {
  const volumeScene = createVolumeScene(scene);
  const volumePass = pass(volumeScene, camera);

  volumePass.setResolutionScale(resolutionScale);

  // Stand in until the pipeline is built, then point at what it draws: the
  // effects are made before it is, and it may be built again
  const placeholders = { color: new Texture(), depth: new DepthTexture(1, 1) };
  const backdrop: SceneBackdrop = {
    color: texture(placeholders.color) as unknown as TextureNode,
    depth: texture(placeholders.depth) as unknown as TextureNode,
  };

  return {
    scene: volumeScene,
    backdrop,
    volumePass,
    composite: (drawn) => {
      backdrop.color.value = drawn.color.value;
      backdrop.depth.value = drawn.depth.value;

      return compositeVolumes(
        drawn,
        volumePass.getTextureNode("output") as unknown as TextureNode,
        camera,
      );
    },
    dispose: () => {
      volumePass.dispose();
      placeholders.color.dispose();
      placeholders.depth.dispose();
    },
  };
};
