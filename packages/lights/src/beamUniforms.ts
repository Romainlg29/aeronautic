import { createSceneFog, type SceneFogUniforms } from "@aeronautic/core";
import { Vector2, Vector3 } from "three";
import { uniform } from "three/tsl";
import type { UniformNode } from "three/webgpu";

/**
 * One beam's uniforms.
 * @internal
 */
export type BeamUniforms = {
  /** The lamp, in the world */
  origin: UniformNode<"vec3", Vector3>;

  /** Its axes in the world: across, up and along the beam */
  across: UniformNode<"vec3", Vector3>;
  up: UniformNode<"vec3", Vector3>;
  along: UniformNode<"vec3", Vector3>;

  /** The cone drawn: the tangents of its half-angles, and its length */
  tangents: UniformNode<"vec2", Vector2>;
  length: UniformNode<"float", number>;

  /** The Gaussian's: one over the spread's half-widths, in radians */
  inverse: UniformNode<"vec2", Vector2>;

  /** Its peak, coloured, in the scene's units: candela times the exposure */
  intensity: UniformNode<"vec3", Vector3>;

  /** The air's extinction per metre, red, green and blue */
  rayleigh: UniformNode<"vec3", Vector3>;
  aerosol: UniformNode<"vec3", Vector3>;

  /** The haze's single scattering albedo and asymmetry */
  albedo: UniformNode<"float", number>;
  asymmetry: UniformNode<"float", number>;

  /** The lamp's lens radius: its light starts from its face, not a point */
  lensMeters: UniformNode<"float", number>;

  /** The scene's fog, written every render */
  fog: SceneFogUniforms;
};

/**
 * Make one beam's uniforms.
 * @returns Fresh uniforms
 * @internal
 */
export const createBeamUniforms = (): BeamUniforms => ({
  origin: uniform(new Vector3()) as UniformNode<"vec3", Vector3>,
  across: uniform(new Vector3(1, 0, 0)) as UniformNode<"vec3", Vector3>,
  up: uniform(new Vector3(0, 1, 0)) as UniformNode<"vec3", Vector3>,
  along: uniform(new Vector3(0, 0, 1)) as UniformNode<"vec3", Vector3>,
  tangents: uniform(new Vector2(0.1, 0.1)) as UniformNode<"vec2", Vector2>,
  length: uniform(1) as UniformNode<"float", number>,
  inverse: uniform(new Vector2(1, 1)) as UniformNode<"vec2", Vector2>,
  intensity: uniform(new Vector3()) as UniformNode<"vec3", Vector3>,
  rayleigh: uniform(new Vector3()) as UniformNode<"vec3", Vector3>,
  aerosol: uniform(new Vector3()) as UniformNode<"vec3", Vector3>,
  albedo: uniform(0.9) as UniformNode<"float", number>,
  asymmetry: uniform(0.7) as UniformNode<"float", number>,
  lensMeters: uniform(0.1) as UniformNode<"float", number>,
  fog: createSceneFog(),
});
