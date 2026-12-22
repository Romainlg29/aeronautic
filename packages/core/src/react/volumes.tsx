import { useFrame, useThree } from "@react-three/fiber";
import {
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  type FC,
  type ReactNode,
} from "react";
import { type Node, RenderPipeline, type WebGPURenderer } from "three/webgpu";
import {
  volume_pass,
  type VolumePass,
  type VolumePassOptions,
} from "../volume-pass";
import { useFrameOrder } from "./frame-order";
import { shared_context } from "./shared-context";

// The volume pass, for React: the pass itself, and the component that makes
// one, hands it to the effects and draws the frame through it

/**
 * The pass the effects inside draw their volumes in, from `volume_pass`:
 * every plume and wing's vapour that is not given a `pass` of its own goes
 * into it. `<Volumes>` provides one; provide your own with
 * `<VolumePassContext value={…}>` round the scene, and render `pass.output`
 */
export const VolumePassContext = shared_context<VolumePass | null>(
  "volume-pass",
  null,
);

/**
 * The pass the nearest `<Volumes>` or `<VolumePassContext>` gives.
 * @returns It, or null outside one: the effects draw in the scene itself
 */
export const useVolumePass = (): VolumePass | null =>
  useContext(VolumePassContext);

/**
 * Props for `<Volumes>`.
 */
export type VolumesProps = VolumePassOptions & {
  /**
   * What the frame becomes, from the pass: bloom it, grade it. Left out, the
   * scene with the volumes on it. Read once, as is `backdropNode`: put what
   * should change in a uniform, or give `<Volumes>` another `key`
   */
  outputNode?: (pass: VolumePass) => Node;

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
 */
export const Volumes: FC<VolumesProps> = ({
  resolutionScale: resolution_scale = 0.5,
  backdropNode: backdrop_node,
  outputNode: output_node,
  children,
}) => {
  const renderer = useThree(
    (state) => state.renderer ?? state.gl,
  ) as unknown as WebGPURenderer;
  const scene = useThree((state) => state.scene);
  const camera = useThree((state) => state.camera);
  const order = useFrameOrder(1);

  // Read once: written inline they are new every render, and a new graph
  // compiles every material that draws in the pass again
  const nodes = useRef({ backdrop_node, output_node });

  const split = useMemo(
    () =>
      volume_pass(scene, camera, {
        backdropNode: nodes.current.backdrop_node,
      }),
    [scene, camera],
  );

  const pipeline = useMemo(
    () =>
      new RenderPipeline(
        renderer,
        nodes.current.output_node?.(split) ?? split.output,
      ),
    [renderer, split],
  );

  // The target only changes size, so nothing is compiled again
  useLayoutEffect(() => {
    split.volumePass.setResolutionScale(resolution_scale);
  }, [split, resolution_scale]);

  useEffect(() => () => split.dispose(), [split]);
  useEffect(() => () => pipeline.dispose(), [pipeline]);

  useFrame(() => pipeline.render(), order);

  return <VolumePassContext value={split}>{children}</VolumePassContext>;
};
