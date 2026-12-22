import type {
  FloatNode,
  Vector2Node,
  Vector3Node,
  SceneBackdrop,
} from "@aeronautic/core";
import type { MeshBasicNodeMaterial } from "three/webgpu";

import type { AfterburnerUniforms } from "./afterburnerUniforms";
import type {
  PlumeContext,
  PlumeFieldHooks,
  PlumeOutlineRadius,
} from "./nodes/plumeTypes";
import type { AfterburnerProfile } from "./types";

/**
 * What one pixel of the plume knows, handed to the `radiance` hook.
 */
export type AfterburnerPixel = {
  context: PlumeContext;

  /** The ray, in the nozzle's frame, and where it enters and leaves the plume */
  origin: Vector3Node;
  direction: Vector3Node;
  span: Vector2Node;

  /** 0 near, 1 mid, 2 far */
  lod: FloatNode;

  /**
   * What the march found: the radiance the plume adds, exposed, and how much of
   * what is behind it still shows through, per primary
   */
  transmittance: Vector3Node;
};

/**
 * Ways to change the plume without rewriting it.
 *
 * Every hook is TSL and is called once, when the material is built, so a hook
 * costs exactly what the nodes it returns cost. Changing the hooks builds a new
 * material; keep the object stable.
 */
export type AfterburnerHooks = PlumeFieldHooks & {
  /** What the pixel adds to the scene, in linear radiance, after exposure */
  radiance?: (rgb: Vector3Node, pixel: AfterburnerPixel) => Vector3Node;

  /**
   * Any nozzle outline, in place of the superellipse the params describe.
   * Every plume in the batch takes it, each turned by its own `nozzleRoll`
   * and relaxing to round over its own `nozzleOutlineLength`.
   */
  outline?: AfterburnerOutline;
};

/**
 * A nozzle exit's outline, as a radius in every direction across the plume.
 */
export type AfterburnerOutline = {
  /**
   * How far out the outline is in one direction, in nozzle radii.
   * Keep its area near a unit circle's, π, and the jet's flow is unchanged.
   */
  radius: PlumeOutlineRadius;

  /**
   * The most `radius` ever returns. The bounds around the plume are widened
   * by it, so anything past it is cut off, and much more than it costs steps.
   */
  reach: number;
};

/**
 * What is compiled into one afterburner material.
 */
export type AfterburnerMaterialOptions = {
  /** The air and the camera to start with, changeable later through uniforms */
  profile?: AfterburnerProfile;

  /** Octaves of eddy noise, 1 to 3 */
  octaves?: number;

  /**
   * Whether to bend what is behind the plume at all
   * Off is one fewer copy of the frame and a little less per pixel
   */
  haze?: boolean;

  hooks?: AfterburnerHooks;

  /** Uniforms to share with another material, so variants stay in step */
  uniforms?: AfterburnerUniforms;

  /**
   * The opaque scene, drawn in a pass of its own, for a plume drawn in
   * another: at a lower resolution, say. Left out, the plume reads the frame
   * it is drawn into
   */
  backdrop?: AfterburnerBackdrop;
};

/**
 * The opaque scene behind the plumes, as a separate pass leaves it: its
 * colour for the haze to bend, its depth for the flame to stop at.
 */
export type AfterburnerBackdrop = SceneBackdrop;

/**
 * An afterburner material and the handles to drive it.
 */
export type AfterburnerMaterial = {
  material: MeshBasicNodeMaterial;
  uniforms: AfterburnerUniforms;

  /** Write a profile into the uniforms. Live, no rebuild. */
  setProfile: (profile: AfterburnerProfile) => void;
};
