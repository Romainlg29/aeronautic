import { useFrame, useLoader } from "@react-three/fiber";
import { useEffect, useMemo } from "react";
import {
  type AnimationAction,
  type AnimationClip,
  AnimationMixer,
  type Object3D,
} from "three";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

// A glTF and its animations, with three's own loader and mixer

/**
 * Let a loader read meshes compressed with meshopt, as the docs' fighter's are.
 * @param loader The loader
 */
const with_meshopt = (loader: GLTFLoader) => {
  loader.setMeshoptDecoder(MeshoptDecoder);
};

/**
 * Load a glTF, suspending until it is there. Loaded once, however many ask.
 * @param url Where it is
 * @returns The glTF, and its `nodes` by name
 */
export const useModel = (url: string) =>
  useLoader(GLTFLoader, url, with_meshopt);

/**
 * A model's animations, played on every frame. None starts by itself.
 * @param clips The glTF's animations
 * @param root What they move
 * @returns An action for each clip, by the clip's name
 */
export const useClips = (
  clips: AnimationClip[],
  root: Object3D,
): Record<string, AnimationAction | undefined> => {
  const mixer = useMemo(() => new AnimationMixer(root), [root]);

  const actions = useMemo(
    () =>
      Object.fromEntries(
        clips.map((clip) => [clip.name, mixer.clipAction(clip)]),
      ),
    [clips, mixer],
  );

  useFrame((_, delta) => {
    mixer.update(delta);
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
