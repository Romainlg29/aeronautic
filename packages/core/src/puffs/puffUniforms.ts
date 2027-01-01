import { type SceneFogUniforms, createSceneFog } from "../scene";
import { Vector3, Matrix3 } from "three";
import { uniform } from "three/tsl";
import type { UniformNode } from "three/webgpu";

type FloatUniform = UniformNode<"float", number>;

type Vec3Uniform = UniformNode<"vec3", Vector3>;

/**
 * The uniforms one puff material is driven by.
 * @internal
 */
export type PuffUniforms = {
  /** The camera, in the canonical frame */
  camera: Vec3Uniform;

  /**
   * Which way the sunlight comes from, in the canonical frame, and the
   * light's colour times its brightness
   */
  sunDirection: Vec3Uniform;
  sun: Vec3Uniform;
  sky: Vec3Uniform;

  exposure: FloatUniform;
  anisotropy: FloatUniform;

  /**
   * The air's axes in the canonical frame now: puffs are scattered in the
   * air, so they stay where they are as the aircraft turns
   */
  air: UniformNode<"mat3", Matrix3>;

  /** The haze between it and the camera, per metre, where it is lit nearby */
  haze: Vec3Uniform;

  /** The fog of the scene it is drawn in, written every render */
  fog: SceneFogUniforms;
};

/**
 * Make the uniforms a puff material is driven by.
 * @returns Fresh uniforms
 * @internal
 */
export const createPuffUniforms = (): PuffUniforms => {
  const vector = (name: string) =>
    uniform(new Vector3()).setName(`puffs_${name}`) as unknown as Vec3Uniform;

  return {
    camera: vector("camera"),
    sunDirection: vector("sunDirection"),
    sun: vector("sun"),
    sky: vector("sky"),
    exposure: uniform(1) as FloatUniform,
    anisotropy: uniform(0.77) as FloatUniform,
    air: uniform(new Matrix3()) as unknown as UniformNode<"mat3", Matrix3>,
    haze: vector("haze"),
    fog: createSceneFog(),
  };
};
