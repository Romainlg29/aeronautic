import { rendererOf } from "./rendererOf";
import { useFrame, useThree } from "@react-three/fiber";
import {
  useContext,
  useLayoutEffect,
  useRef,
  type FC,
  type ReactNode,
} from "react";
import { type Node, RenderPipeline, type WebGPURenderer } from "three/webgpu";
import {
  createVolumePass,
  type VolumePass,
  type VolumePassOptions,
  type VolumeTarget,
} from "../volumePass";
import { useInstance } from "./useInstance";
import { useFrameOrder } from "./frameOrder";
import { sharedContext } from "./sharedContext";

// The volume pass, for React: the pass itself, and the component that makes
// one, hands it to the effects and draws the frame through it

/**
 * The pass the effects inside draw their volumes in, from `createVolumePass`:
 * every plume and wing's vapour that is not given a `pass` of its own goes
 * into it. `<Volumes>` provides one; provide your own, or a `createVolumeLayer`,
 * with `<VolumePassContext value={…}>` round the scene
 */
export const VolumePassContext = sharedContext<VolumeTarget | null>(
  "volume-pass",
  null,
);

/**
 * The pass the nearest `<Volumes>` or `<VolumePassContext>` gives.
 * @returns It, or null outside one: the effects draw in the scene itself
 * @example
 * ```tsx
 * import { useVolumePass } from "@aeronautic/core/react";
 *
 * export const PassSize = () => {
 *   const pass = useVolumePass();
 *
 *   return <>{pass?.volumePass.getResolutionScale() ?? 1}</>;
 * };
 * ```
 */
export const useVolumePass = (): VolumeTarget | null =>
  useContext(VolumePassContext);

/**
 * Props for `<Volumes>`.
 */
export type VolumesProps = Omit<VolumePassOptions, "backdropNode"> & {
  /**
   * What the opaque scene becomes before the volumes are laid over it: an
   * atmosphere's haze, its sky where nothing was drawn. Read once: put what
   * should change in a uniform
   */
  initialBackdropNode?: VolumePassOptions["backdropNode"];

  /**
   * What the frame becomes, from the pass: bloom it, grade it. Left out, the
   * scene with the volumes on it. Read once: put what should change in a
   * uniform, or give `<Volumes>` another `key`
   */
  initialOutputNode?: (pass: VolumePass) => Node;

  children?: ReactNode;
};

/**
 * Draw the effects inside at half the frame's resolution, over the scene at
 * its own: a quarter of the pixels to march, and little of it seen.
 *
 * Put it in the `<Canvas>`, round the effects. It takes over rendering, so a
 * canvas has one, and no other render pipeline.
 * @param props How finely, what the frame becomes, and the effects
 * @returns The effects
 * @example
 * ```tsx
 * import { Volumes } from "@aeronautic/core/react";
 * import type { ReactNode } from "react";
 *
 * export const Effects = ({ children }: { children: ReactNode }) => (
 *   <Volumes resolutionScale={0.5}>{children}</Volumes>
 * );
 * ```
 */
export const Volumes: FC<VolumesProps> = ({
  resolutionScale = 0.5,
  initialBackdropNode,
  initialOutputNode,
  children,
}) => {
  const renderer = useThree(rendererOf) as WebGPURenderer;
  const scene = useThree((state) => state.scene);
  const camera = useThree((state) => state.camera);
  const order = useFrameOrder(1);

  // Read once: written inline they are new every render, and a new graph
  // compiles every material that draws in the pass again
  const nodes = useRef({ initialBackdropNode, initialOutputNode });

  const split = useInstance(
    () =>
      createVolumePass(scene, camera, {
        backdropNode: nodes.current.initialBackdropNode,
      }),
    [scene, camera],
  );

  const pipeline = useInstance(
    () =>
      new RenderPipeline(
        renderer,
        nodes.current.initialOutputNode?.(split) ?? split.output,
      ),
    [renderer, split],
  );

  // The target only changes size, so nothing is compiled again
  useLayoutEffect(() => {
    split.volumePass.setResolutionScale(resolutionScale);
  }, [split, resolutionScale]);

  useFrame(() => pipeline.render(), order);

  return <VolumePassContext value={split}>{children}</VolumePassContext>;
};
