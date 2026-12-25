import {
  createSceneFog,
  sceneFogFactor,
  type FloatNode,
  type SceneFogUniforms,
  type Vector3Node,
} from "@aeronautic/core";
import {
  CustomBlending,
  DoubleSide,
  OneFactor,
  OneMinusSrcAlphaFactor,
  Vector3,
} from "three";
import { dot, exp, max, normalize, uniform, vec3 } from "three/tsl";
import { MeshBasicNodeMaterial, type UniformNode } from "three/webgpu";
import type { RotorLook } from "../types";

// The light the dust and the vapor scatter, the same for both but for what
// they are made of. See docs/design/rotor.md

type FloatUniform = UniformNode<"float", number>;
type VectorUniform = UniformNode<"vec3", Vector3>;

/**
 * The light on something that scatters it.
 * @internal
 */
export type LookUniforms = {
  /** Which way the sunlight comes from, in the camera's view */
  sunDirection: VectorUniform;

  /**
   * The sunlight scattered once, scattered many times, and the light from
   * round it, the albedo and the exposure in all three
   */
  sun: VectorUniform;
  multiple: VectorUniform;
  sky: VectorUniform;

  /** Henyey and Greenstein's g */
  asymmetry: FloatUniform;

  fog: SceneFogUniforms;
};

/**
 * Make the light's uniforms.
 * @returns Fresh uniforms
 * @internal
 */
export const createLookUniforms = (): LookUniforms => ({
  sunDirection: uniform(new Vector3(0, 1, 0)) as unknown as VectorUniform,
  sun: uniform(new Vector3()) as unknown as VectorUniform,
  multiple: uniform(new Vector3()) as unknown as VectorUniform,
  sky: uniform(new Vector3()) as unknown as VectorUniform,
  asymmetry: uniform(0.7) as FloatUniform,
  fog: createSceneFog(),
});

/**
 * What scatters the light.
 * @internal
 */
export type Scatterer = {
  /** What of it it scatters, linear RGB */
  albedo: readonly [number, number, number];

  /** How far forward, Henyey and Greenstein's g */
  asymmetry: number;

  /** What the ground under it sends back up */
  groundReflectance: number;
};

/**
 * Write the light on something: the sun's, and from round it the sky's and
 * what the ground under it reflects, half each.
 * @param uniforms Its uniforms
 * @param look The light
 * @param scatterer What it is made of
 * @param sunHeight The sine of the sun's height over the horizon
 * @internal
 */
export const writeLight = (
  uniforms: LookUniforms,
  look: RotorLook,
  { albedo, asymmetry, groundReflectance }: Scatterer,
  sunHeight: number,
) => {
  const { sun, multiple, sky } = uniforms;
  const lit = Math.max(sunHeight, 0) / Math.PI;

  for (let channel = 0; channel < 3; channel++) {
    const sunlight = look.sunColor[channel] * look.sunIntensity;
    const skylight = look.skyColor[channel] * look.skyIntensity;
    const scattered = albedo[channel] * look.exposure;
    const ground =
      groundReflectance * albedo[channel] * (sunlight * lit + skylight);

    sun.value.setComponent(channel, sunlight * scattered);

    // What is scattered again and again takes the grains' colour each time
    multiple.value.setComponent(
      channel,
      (sunlight * scattered * albedo[channel]) / Math.PI,
    );
    sky.value.setComponent(channel, ((skylight + ground) / 2) * scattered);
  }

  uniforms.asymmetry.value = Math.min(Math.max(asymmetry, -0.95), 0.95);
};

/**
 * The light something scatters to the camera, for what of it is stopped: the
 * sun's once, the sun's again with no direction left in it, and the sky's.
 * @param uniforms The light
 * @param view Where it is, in the camera's view
 * @param shade The optical depth the sunlight crossed to it
 * @param through And the depth it would cross in all
 * @returns The radiance, fogged
 * @internal
 */
export const scatterLight = (
  uniforms: LookUniforms,
  view: Vector3Node,
  shade: FloatNode,
  through: FloatNode,
): Vector3Node => {
  const asymmetry = uniforms.asymmetry as unknown as FloatNode;
  const square = asymmetry.mul(asymmetry);
  const cosine = dot(
    normalize(view),
    uniforms.sunDirection as unknown as Vector3Node,
  );
  const turned = max(square.add(1).sub(asymmetry.mul(cosine).mul(2)), 1e-4);
  const phase = square
    .oneMinus()
    .div(turned.mul(turned.sqrt()))
    .div(4 * Math.PI);
  const sun = uniforms.sun as unknown as Vector3Node;
  const sky = uniforms.sky as unknown as Vector3Node;

  // Light scattered often goes deeper: its depth is (1 - g) of the straight.
  // The deeper the cloud, the more of it comes back, as off a white wall
  const isotropic = asymmetry.oneMinus();
  const deep = exp(shade.mul(isotropic).negate());
  const returned = exp(through.mul(isotropic).negate()).oneMinus();
  const color = sun
    .mul(phase.mul(exp(shade.negate())))
    .add((uniforms.multiple as unknown as Vector3Node).mul(deep).mul(returned))
    .add(sky.mul(deep));
  const fog = sceneFogFactor(uniforms.fog, max(view.z.negate(), 0));

  return color
    .mul(fog.oneMinus())
    .add(
      vec3(uniforms.fog.color as unknown as Vector3Node).mul(fog),
    ) as unknown as Vector3Node;
};

/**
 * A material that adds what it scatters over what it lets through.
 * @param name Its name
 * @returns The material, with nothing in it yet
 * @internal
 */
export const createScatteringMaterial = (
  name: string,
): MeshBasicNodeMaterial => {
  const material = new MeshBasicNodeMaterial();

  material.name = name;
  material.transparent = true;
  material.blending = CustomBlending;
  material.blendSrc = OneFactor;
  material.blendDst = OneMinusSrcAlphaFactor;
  material.blendSrcAlpha = OneFactor;
  material.blendDstAlpha = OneMinusSrcAlphaFactor;
  material.depthTest = false;
  material.depthWrite = false;
  material.side = DoubleSide;
  material.fog = false;

  return material;
};
