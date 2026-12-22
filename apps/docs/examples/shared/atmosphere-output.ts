import type { SceneBackdrop, VolumePass } from "@aeronautic/core";
import { bloom } from "three/addons/tsl/display/BloomNode.js";
import {
  cameraFar,
  cameraNear,
  mix,
  perspectiveDepthToViewZ,
  select,
  smoothstep,
  vec4,
} from "three/tsl";
import type { Node } from "three/webgpu";
import { PARAMETERS } from "./atmosphere-units";
import { aerialPerspective } from "./takram-nodes";

/** Takram's extinction at sea level, per kilometre, in its bluest channel. */
const BLUEST_EXTINCTION_PER_KILOMETER = Math.max(
  ...PARAMETERS.rayleighScattering
    .clone()
    .add(PARAMETERS.mieExtinction)
    .toArray(),
);

/**
 * How far the air takes one display step, 1/256, off what is behind it: about
 * 104 m. Nearer, takram's aerial perspective adds only its own rounding.
 */
const AIR_VISIBLE_METERS =
  (-Math.log(1 - 1 / 256) / BLUEST_EXTINCTION_PER_KILOMETER) * 1000;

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
 * over: seen through the air from where the air first shows, the sky behind.
 */
export const underAtmosphere = ({
  color,
  depth,
}: SceneBackdrop): Node<"vec4"> => {
  const distance = perspectiveDepthToViewZ(
    depth.r,
    cameraNear,
    cameraFar,
  ).negate();

  // The far plane's depth gives no distance in a float: it is sky
  const air = select(
    depth.r.greaterThanEqual(1),
    1,
    smoothstep(AIR_VISIBLE_METERS, 2 * AIR_VISIBLE_METERS, distance),
  );

  return mix(color, aerialPerspective(color, depth), air);
};

/**
 * The frame through the lens's glare: what it scatters leaves the image and
 * lands round it, from every pixel, the light conserved.
 */
export const withGlare = ({ output }: VolumePass): Node<"vec4"> => {
  const glare = bloom(output, VEILING_GLARE / BLOOM_WEIGHTS, BLOOM_RADIUS, 0);

  return vec4(output.rgb.mul(1 - VEILING_GLARE).add(glare.rgb), 1);
};
