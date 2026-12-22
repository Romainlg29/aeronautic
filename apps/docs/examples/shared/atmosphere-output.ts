import type { SceneBackdrop, VolumePass } from "@aeronautic/core";
import type { Atmosphere } from "@earthkit/globe";
import {
  createScreenCameraNodes,
  screenViewDirection,
  viewToWorldDirection,
} from "@earthkit/globe/nodes";
import { bloom } from "three/addons/tsl/display/BloomNode.js";
import { Fn, isBackgroundDepth, select, uv, vec3, vec4 } from "three/tsl";
import type { Node } from "three/webgpu";
import { groundRadiance } from "./atmosphere-ground";
import type { EarthCamera } from "./earth-frame";

/** The share of the light a lens scatters over the frame: ISO 9358. */
const VEILING_GLARE = 0.02;

/**
 * Three's bloom adds five blurred levels, each at mix(f, 1.2 - f, radius):
 * their sum is how much of the light it adds back.
 */
const BLOOM_RADIUS = 0.2;
const BLOOM_WEIGHTS = [1, 0.8, 0.6, 0.4, 0.2].reduce(
  (sum, factor) => sum + factor + (1.2 - 2 * factor) * BLOOM_RADIUS,
  0,
);

/**
 * The opaque scene under the atmosphere, for the plumes and the vapour to go
 * over: seen through the air, the sky and the ground behind.
 */
export const createBackdrop = (atmosphere: Atmosphere, camera: EarthCamera) => {
  const sky = atmosphere.createBackdropNode(camera);
  const cameraNodes = atmosphere.context.createCameraNodes(camera);
  const { projectionMatrixInverse, worldMatrix } =
    createScreenCameraNodes(camera);

  return ({ color, depth }: SceneBackdrop): Node<"vec4"> =>
    Fn(() => {
      const direction = viewToWorldDirection(
        screenViewDirection(uv(), projectionMatrixInverse),
        worldMatrix,
      ).toConst();
      const ground = groundRadiance(atmosphere, cameraNodes, direction);
      const seen = select(
        isBackgroundDepth(depth.r),
        ground.mul(color.a.oneMinus()),
        vec3(0),
      );

      return vec4(sky({ color, depth }).rgb.add(seen), 1);
    })();
};

/**
 * The frame through the lens's glare: what it scatters leaves the image and
 * lands round it, from every pixel, the light conserved.
 */
export const withGlare = ({ output }: VolumePass): Node<"vec4"> => {
  const glare = bloom(output, VEILING_GLARE / BLOOM_WEIGHTS, BLOOM_RADIUS, 0);

  return vec4(output.rgb.mul(1 - VEILING_GLARE).add(glare.rgb), 1);
};
