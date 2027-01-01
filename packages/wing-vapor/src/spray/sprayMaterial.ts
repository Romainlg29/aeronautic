import {
  createPremultipliedMaterial,
  createSceneFog,
  gaussianPuff,
  sceneFogFactor,
  type FloatNode,
  type SceneBackdrop,
  type Vector3Node,
  type Vector4Node,
} from "@aeronautic/core";
import { Vector3 } from "three";
import {
  Fn,
  If,
  attribute,
  cameraWorldMatrix,
  dot,
  exp,
  float,
  max,
  mix,
  normalize,
  uniform,
  varying,
  vec3,
  vec4,
} from "three/tsl";
import type { MeshBasicNodeMaterial } from "three/webgpu";
import { latticeNoise } from "../nodes/noise";

/** How far out a puff's square is drawn, in σ */
const REACH_SIGMAS = 2.8;

/** What a puff still has there, taken off it all so that its rim is nothing */
const EDGE = Math.exp(-(REACH_SIGMAS ** 2) / 2);

/** Torn twice as deep, it still stops less than a tenth of an 8 bit step */
const FAINTEST = 2e-4;

/** How far forward drops scatter, Henyey and Greenstein's g */
const ASYMMETRY = 0.8;

/**
 * What each puff is given for a frame: where it is in the camera's view and its
 * σ; its depth, its seed, and how much spray is over it and right through it.
 * @internal
 */
export const SPRAY_ATTRIBUTES = ["sprayPlace", "sprayOptics"] as const;

/**
 * The light on the spray.
 * @returns The uniforms
 * @internal
 */
export const createSprayUniforms = () => ({
  /** Which way the sun is, in the camera's view */
  sunView: uniform(new Vector3(0, 1, 0)).setName("spray_sunView"),
  sun: uniform(new Vector3()).setName("spray_sun"),
  sky: uniform(new Vector3()).setName("spray_sky"),
  fog: createSceneFog(),
});

/** @internal */
export type SprayUniforms = ReturnType<typeof createSprayUniforms>;

/** The light a puff sends to the camera, for what of it is stopped */
const lightSpray = (
  uniforms: SprayUniforms,
  center: Vector3Node,
  over: FloatNode,
  through: FloatNode,
) => {
  const cosine = dot(
    normalize(center),
    uniforms.sunView as unknown as Vector3Node,
  );
  const turned = max(
    float(1 + ASYMMETRY ** 2).sub(cosine.mul(2 * ASYMMETRY)),
    1e-3,
  );
  const once = turned
    .pow(-1.5)
    .mul((1 - ASYMMETRY ** 2) / (4 * Math.PI))
    .mul(exp(over.negate()));

  // Scattered on and on it comes back as off a white wall, the more the deeper
  const deep = exp(over.mul(ASYMMETRY - 1));
  const again = exp(through.mul(ASYMMETRY - 1))
    .oneMinus()
    .mul(deep)
    .div(Math.PI);
  const lit = (uniforms.sun as unknown as Vector3Node)
    .mul(once.add(again))
    .add((uniforms.sky as unknown as Vector3Node).mul(deep));
  const fogged = sceneFogFactor(uniforms.fog, max(center.z.negate(), 0));

  return mix(lit, vec3(uniforms.fog.color as unknown as Vector3Node), fogged);
};

/** How ragged a puff is at one point, 0 to 2 */
const tear = (miss: Vector3Node, seed: FloatNode): FloatNode => {
  // Torn in the world's axes, so it holds still as the camera turns
  const torn = cameraWorldMatrix
    .mul(vec4(miss, 0))
    .xyz.add(seed.mul(89)) as unknown as Vector3Node;
  const coarse = latticeNoise(torn.mul(1.3) as unknown as Vector3Node);
  const fine = latticeNoise(torn.mul(3.7) as unknown as Vector3Node);

  return coarse
    .mul(0.6)
    .add(fine.mul(0.4))
    .smoothstep(0.2, 0.8)
    .mul(2) as unknown as FloatNode;
};

/**
 * What the spray is drawn with.
 * @param uniforms The light on it
 * @param backdrop The opaque scene, when drawn in core's volume pass
 * @returns The material
 * @internal
 */
export const createSprayMaterial = (
  uniforms: SprayUniforms,
  backdrop?: SceneBackdrop,
): MeshBasicNodeMaterial => {
  const place = attribute("sprayPlace", "vec4") as unknown as Vector4Node;
  const optics = attribute("sprayOptics", "vec4") as unknown as Vector4Node;
  const center = place.xyz as unknown as Vector3Node;
  const puff = gaussianPuff({
    center,
    sigma: max(place.w, 1e-3) as unknown as FloatNode,
    reachSigmas: REACH_SIGMAS,
    backdrop,
  });
  const color = varying(
    lightSpray(
      uniforms,
      center,
      optics.z as unknown as FloatNode,
      optics.w as unknown as FloatNode,
    ),
  );
  const depth = varying(optics.x);
  const seed = varying(optics.y) as unknown as FloatNode;

  const drawn = Fn(() => {
    const whole = max(exp(puff.missSquare.mul(-0.5)).sub(EDGE), 0)
      .mul(depth)
      .mul(puff.shown)
      .toVar();
    const stopped = float(0).toVar();

    // Most of what a square covers is its corners, its faint rim, or behind
    // something: none of it is torn
    If(whole.greaterThan(FAINTEST), () => {
      stopped.assign(exp(whole.mul(tear(puff.miss, seed)).negate()).oneMinus());
    });

    return vec4(color.mul(stopped), stopped);
  });
  const material = createPremultipliedMaterial("SeaSprayMaterial");

  material.vertexNode = puff.position;
  material.fragmentNode = drawn();

  return material;
};
