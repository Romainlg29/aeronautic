import { createSceneFog, type SceneFogUniforms } from "@aeronautic/core";
import { Vector3 } from "three";
import { uniform } from "three/tsl";
import type { UniformNode } from "three/webgpu";
import type { PuffLook } from "../look";

type ColorUniform = UniformNode<"vec3", Vector3>;

/**
 * What every puff of an effect shares.
 * @internal
 */
export type PuffUniforms = {
  fire: ColorUniform;
  fresh: ColorUniform;
  faded: ColorUniform;

  /** The sun's and the sky's light, colour times intensity */
  sun: ColorUniform;
  sky: ColorUniform;
  sunDirection: ColorUniform;
  fog: SceneFogUniforms;
};

const vector = () => uniform(new Vector3()) as unknown as ColorUniform;

/**
 * Make the uniforms.
 * @returns Fresh uniforms, black until written
 * @internal
 */
export const createPuffUniforms = (): PuffUniforms => ({
  fire: vector(),
  fresh: vector(),
  faded: vector(),
  sun: vector(),
  sky: vector(),
  sunDirection: vector(),
  fog: createSceneFog(),
});

/**
 * Write a look into them.
 * @param uniforms The uniforms
 * @param look The look
 * @internal
 */
export const writePuffLook = (uniforms: PuffUniforms, look: PuffLook) => {
  uniforms.fire.value
    .fromArray(look.fireColor)
    .multiplyScalar(look.fireBrightness);
  uniforms.fresh.value.fromArray(look.smokeColor);
  uniforms.faded.value.fromArray(look.fadedSmokeColor);
  uniforms.sun.value.fromArray(look.sunColor).multiplyScalar(look.sunIntensity);
  uniforms.sky.value.fromArray(look.skyColor).multiplyScalar(look.skyIntensity);
  uniforms.sunDirection.value.fromArray(look.sunDirection).normalize();
};
