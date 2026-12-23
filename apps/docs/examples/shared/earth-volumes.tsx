import { createVolumeLayer } from "@aeronautic/core";
import { useInstance, VolumePassContext } from "@aeronautic/core/react";
import { useCloudsInstance } from "@earthkit/clouds/react";
import { useEarth } from "@earthkit/globe/react";
import { useThree } from "@react-three/fiber";
import {
  type FC,
  type ReactNode,
  type RefObject,
  useLayoutEffect,
} from "react";
import { type Camera, type Object3D, Vector3 } from "three";
import { convertToTexture, distance, Fn, If, mix, uniform } from "three/tsl";
import type { Node, TextureNode } from "three/webgpu";

/**
 * Between earthkit's own steps: over the haze, the sky and the clouds (-100),
 * which would be drawn across a plume, and under the rain (-50).
 */
const AFTER_THE_CLOUDS = -75;

/** How far something is from the camera as each frame is drawn, in metres. */
const distanceFrom = (camera: Camera, object: RefObject<Object3D | null>) => {
  const eye = new Vector3();
  const at = new Vector3();

  return uniform(0).onRenderUpdate(() => {
    if (!object.current) return 0;

    at.setFromMatrixPosition(object.current.matrixWorld);

    return eye.setFromMatrixPosition(camera.matrixWorld).distanceTo(at);
  });
};

/**
 * Takes the effects off a frame again by as much as the clouds hide. The clouds
 * are read only where an effect was drawn, which is little of the frame.
 */
const fadeInClouds = (
  before: Node<"vec4">,
  after: Node<"vec4">,
  throughClouds: () => Node<"float">,
) =>
  Fn(() => {
    const bare = before.toConst();
    const drawn = after.toVar();

    If(distance(bare, drawn).greaterThan(0), () => {
      drawn.assign(mix(bare, drawn, throughClouds()));
    });

    return drawn;
  })();

type EarthVolumesProps = {
  /** What the effects are on: they are taken to be as far off as it is */
  around: RefObject<Object3D | null>;
  children: ReactNode;
};

/**
 * Draws the aeronautic effects inside as one step of earthkit's
 * `<RenderPipeline>`: they see through its frame, fade in its clouds, and its
 * rain falls over them. Put it inside `<Clouds>`.
 */
export const EarthVolumes: FC<EarthVolumesProps> = ({ around, children }) => {
  const earth = useEarth();
  const clouds = useCloudsInstance();
  const scene = useThree((state) => state.scene);
  const camera = useThree((state) => state.camera);
  const layer = useInstance(
    () => createVolumeLayer(scene, camera),
    [scene, camera],
  );

  useLayoutEffect(() => {
    const distanceMeters = distanceFrom(camera, around);
    const transmittance = clouds.createTransmittanceAlongRay(camera);

    return earth.renderPasses.register({
      name: "aeronautic-volumes",
      stage: "radiance",
      order: AFTER_THE_CLOUDS,
      build: ({ color, depth, disposeOnRebuild }) => {
        const drawn = convertToTexture(color) as unknown as TextureNode;

        disposeOnRebuild(drawn);

        const laid = layer.composite({
          color: drawn,
          depth: depth as unknown as TextureNode,
        });

        return fadeInClouds(
          drawn as unknown as Node<"vec4">,
          laid as unknown as Node<"vec4">,
          () => transmittance(distanceMeters),
        );
      },
    });
  }, [earth, clouds, camera, around, layer]);

  return <VolumePassContext value={layer}>{children}</VolumePassContext>;
};
