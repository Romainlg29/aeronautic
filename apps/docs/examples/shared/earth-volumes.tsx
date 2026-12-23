import { createVolumeLayer } from "@aeronautic/core";
import { useInstance, VolumePassContext } from "@aeronautic/core/react";
import { useEarth } from "@earthkit/globe/react";
import { useThree } from "@react-three/fiber";
import { type FC, type ReactNode, useLayoutEffect } from "react";
import { convertToTexture } from "three/tsl";
import type { TextureNode } from "three/webgpu";

/**
 * Between earthkit's own steps: over the haze, the sky and the clouds (-100),
 * which would be drawn across a plume, and under the rain (-50).
 */
const AFTER_THE_CLOUDS = -75;

/**
 * Draws the aeronautic effects inside as one step of earthkit's
 * `<RenderPipeline>`: they see through its frame, and its rain falls over
 * them. Put it anywhere inside `<Earth>`.
 */
export const EarthVolumes: FC<{ children: ReactNode }> = ({ children }) => {
  const earth = useEarth();
  const scene = useThree((state) => state.scene);
  const camera = useThree((state) => state.camera);
  const layer = useInstance(
    () => createVolumeLayer(scene, camera),
    [scene, camera],
  );

  useLayoutEffect(
    () =>
      earth.renderPasses.register({
        name: "aeronautic-volumes",
        stage: "radiance",
        order: AFTER_THE_CLOUDS,
        build: ({ color, depth, disposeOnRebuild }) => {
          const drawn = convertToTexture(color) as unknown as TextureNode;

          disposeOnRebuild(drawn);

          return layer.composite({
            color: drawn,
            depth: depth as unknown as TextureNode,
          });
        },
      }),
    [earth, layer],
  );

  return <VolumePassContext value={layer}>{children}</VolumePassContext>;
};
