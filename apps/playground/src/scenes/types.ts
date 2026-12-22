import type { PerspectiveCamera, Scene } from "three";
import type { Node, WebGPURenderer } from "three/webgpu";

/** What a scene is given to build in. */
export type SceneContext = {
  scene: Scene;
  camera: PerspectiveCamera;
  renderer: WebGPURenderer;
};

/** What a scene gives back. */
export type BuiltScene = {
  /** Seconds to run before the picture is taken */
  seconds: number;

  /** Moves things, before each frame */
  update?: (deltaSeconds: number) => void;

  /** The frame, when a pass draws it rather than the renderer */
  outputNode?: Node<"vec4">;
};

export type BuildScene = (
  context: SceneContext,
) => BuiltScene | Promise<BuiltScene>;
