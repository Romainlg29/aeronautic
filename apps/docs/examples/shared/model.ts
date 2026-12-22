import { useInstance } from "@aeronautic/core/react";
import { useFrame, useLoader } from "@react-three/fiber";
import { useEffect } from "react";
import { type AnimationClip, AnimationMixer, type Object3D } from "three";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

/** Lets a loader read meshes compressed with meshopt, as the fighter's are. */
const withMeshopt = (loader: GLTFLoader) => {
  loader.setMeshoptDecoder(MeshoptDecoder);
};

/**
 * Loads a glTF with three's own loader, suspending until it is there. Loaded
 * once, however many ask.
 * @param url Where it is
 * @returns The glTF, and its `nodes` by name
 */
export const useModel = (url: string) =>
  useLoader(GLTFLoader, url, withMeshopt);

/**
 * A model's animations, played on every frame. None starts by itself.
 * @param clips The glTF's animations
 * @param root What they move
 * @returns An action for each clip, by the clip's name
 */
export const useClips = (clips: AnimationClip[], root: Object3D) => {
  const mixer = useInstance(() => new AnimationMixer(root), [root]);
  const actions = useInstance(
    () => new Map(clips.map((clip) => [clip.name, mixer.clipAction(clip)])),
    [clips, mixer],
  );

  useFrame((_state, deltaSeconds) => {
    mixer.update(deltaSeconds);
  });

  // Stopping puts the model back as it was loaded: it outlives the example
  useEffect(
    () => () => {
      mixer.stopAllAction();
      mixer.uncacheRoot(root);
    },
    [mixer, root],
  );

  return actions;
};
