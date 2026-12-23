import { Color, Scene, type Camera, type Object3D } from "three";
import { convertToTexture, pass } from "three/tsl";
import type { PassNode, TextureNode } from "three/webgpu";
import type { Vector4Node } from "./nodeTypes";
import { compositeVolumes } from "./volume/compositeVolumes";

/**
 * The opaque scene, drawn in a pass of its own, as a volume drawn in another
 * reads it: its colour to see through, and its depth to stop at.
 */
export type SceneBackdrop = {
  /** Its colour */
  color: TextureNode;

  /** Its depth */
  depth: TextureNode;
};

/**
 * How `createVolumePass` draws the volumes.
 */
export type VolumePassOptions = {
  /**
   * The volumes' resolution against the frame's. A raymarch costs per pixel,
   * and flame and fog are soft enough that half of it, a quarter of the
   * pixels, is seldom seen
   */
  resolutionScale?: number;

  /**
   * What the opaque scene becomes before the volumes are laid over it, from
   * its colour and depth: an atmosphere's aerial perspective, its sky where
   * nothing was drawn. The volumes see through it and are composited over
   * it, so a sky drawn here is behind them rather than over them. Drawn to a
   * texture of its own, once a frame. Left out, the scene as it was drawn
   */
  backdropNode?: (scene: SceneBackdrop) => Vector4Node;
};

/**
 * What an effect needs of the pass its volumes are drawn in: what
 * `createVolumePass` and `createVolumeLayer` both make.
 */
export type VolumeTarget = {
  /**
   * Where the volumes' meshes go instead of the scene: a plume batch's, a
   * wing's vapour. Their components put them there when given this pass
   */
  scene: Scene;

  /**
   * What the volumes read the opaque scene from: its colour, as whatever is
   * drawn before them made it, and its depth
   */
  backdrop: SceneBackdrop;

  /** The volumes alone, premultiplied, at the reduced resolution */
  volumePass: PassNode;

  /** Free what the passes draw to. Drawn again, they make it anew */
  dispose: () => void;
};

/**
 * The opaque scene and the volumes in passes of their own, composited.
 */
export type VolumePass = VolumeTarget & {
  /** The scene at full resolution, without the volumes */
  scenePass: PassNode;

  /**
   * The two composited at full resolution, for a render pipeline's output or
   * whatever comes after it, bloom say
   */
  output: Vector4Node;
};

/**
 * The volumes' own scene, fogged as the one they are drawn over. Cleared to
 * nothing, whatever the renderer's clear colour, so what is left is them.
 * @internal
 */
export const createVolumeScene = (scene: Object3D): Scene => {
  const volumeScene = new Scene();
  const keptColor = new Color();
  let keptAlpha = 1;

  volumeScene.onBeforeRender = (renderer) => {
    volumeScene.fog = (scene as Partial<Scene>).fog ?? null;
    renderer.getClearColor(keptColor);
    keptAlpha = renderer.getClearAlpha();
    renderer.setClearColor(0x000000, 0);
  };

  volumeScene.onAfterRender = (renderer) => {
    renderer.setClearColor(keptColor, keptAlpha);
  };

  return volumeScene;
};

/**
 * Draw raymarched volumes at a lower resolution than the scene, and composite
 * them with a depth-aware upsample, so edges in front of them stay sharp.
 *
 * Hand the result to the effects' components as `pass`, or put their meshes in
 * `pass.scene` and build them with `backdrop: pass.backdrop`. Use
 * `pass.output` as the render pipeline's output.
 * @param scene The scene, volumes left out of it
 * @param camera The camera
 * @param options How finely to draw the volumes
 * @returns The passes, and the composite
 * @example
 * ```tsx
 * import { createVolumePass } from "@aeronautic/core";
 * import { type WebGPURenderer, RenderPipeline } from "three/webgpu";
 * import { Scene, PerspectiveCamera } from "three";
 *
 * declare const renderer: WebGPURenderer;
 *
 * const scene = new Scene();
 * const camera = new PerspectiveCamera();
 * const pass = createVolumePass(scene, camera, { resolutionScale: 0.5 });
 * const pipeline = new RenderPipeline(renderer);
 *
 * pipeline.outputNode = pass.output;
 * ```
 */
export const createVolumePass = (
  scene: Object3D,
  camera: Camera,
  options: VolumePassOptions = {},
): VolumePass => {
  const { resolutionScale = 0.5, backdropNode } = options;
  const scenePass = pass(scene, camera);
  const volumeScene = createVolumeScene(scene);
  const volumePass = pass(volumeScene, camera);

  volumePass.setResolutionScale(resolutionScale);

  const drawn = scenePass.getTextureNode("output") as unknown as TextureNode;
  const depth = scenePass.getTextureNode("depth") as unknown as TextureNode;

  // What the volumes stand in front of: the scene, or what it was made into
  const color = backdropNode
    ? (convertToTexture(
        backdropNode({ color: drawn, depth }),
      ) as unknown as TextureNode)
    : drawn;
  const backdrop = { color, depth };

  return {
    scene: volumeScene,
    backdrop,
    scenePass,
    volumePass,
    output: compositeVolumes(
      backdrop,
      volumePass.getTextureNode("output") as unknown as TextureNode,
      camera,
    ),
    dispose: () => {
      scenePass.dispose();
      volumePass.dispose();

      // The backdrop's own texture; the scene's went with its pass
      if (color !== drawn) color.dispose();
    },
  };
};
