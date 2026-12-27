import {
  createPremultipliedMaterial,
  gaussianPuff,
  valueNoise,
  type FloatNode,
  type SceneBackdrop,
  type Vector3Node,
  type Vector4Node,
} from "@aeronautic/core";
import { Vector3 } from "three";
import {
  attribute,
  cameraWorldMatrix,
  dot,
  exp,
  float,
  max,
  smoothstep,
  sqrt,
  uniform,
  varying,
  vec4,
} from "three/tsl";
import type { MeshBasicNodeMaterial } from "three/webgpu";

// The puffs, each a Gaussian blob met in closed form
// See docs/design/tires.md

/** How far out a puff's square is drawn, in σ: 1 % of it is left there */
const REACH_SIGMAS = 3;

/** How many tears there are to a σ */
const TEARS = 1.6;

/**
 * What each puff is given every frame: where it is in the camera's view and its
 * σ; the sunlight it scatters and its depth; the sky's and which it is.
 * @internal
 */
export const PUFF_ATTRIBUTES = ["puffPlace", "puffSun", "puffSky"] as const;

/**
 * The sun, as the material reads it: which way it is, in the camera's view.
 * @returns The uniform
 * @internal
 */
export const createSunUniform = () =>
  uniform(new Vector3(0, 1, 0)).setName("tires_sunView");

const readInstance = (name: (typeof PUFF_ATTRIBUTES)[number]) =>
  attribute(name, "vec4") as unknown as Vector4Node;

/**
 * The material the puffs are drawn with.
 * @param sunView From `createSunUniform`
 * @param backdrop The opaque scene, when drawn in core's volume pass
 * @returns The material
 * @internal
 */
export const createPuffMaterial = (
  sunView: ReturnType<typeof createSunUniform>,
  backdrop?: SceneBackdrop,
): MeshBasicNodeMaterial => {
  const place = readInstance("puffPlace");
  const sun = varying(readInstance("puffSun")) as unknown as Vector4Node;
  const sky = varying(readInstance("puffSky")) as unknown as Vector4Node;
  const { position, direction, miss, missSquare, shown } = gaussianPuff({
    center: place.xyz as unknown as Vector3Node,
    sigma: max(place.w, 1e-4) as unknown as FloatNode,
    reachSigmas: REACH_SIGMAS,
    backdrop,
  });

  // Torn by eddies smaller than itself, which hold still as the camera turns
  const inWorld = cameraWorldMatrix.mul(vec4(miss, 0)).xyz;
  const torn = valueNoise(
    inWorld.mul(TEARS).add(sky.w.mul(7.3)) as unknown as Vector3Node,
  );
  const tau = sun.w.mul(exp(missSquare.mul(-0.5))).mul(torn.mul(torn).mul(3));
  const alpha = float(1).sub(exp(tau.mul(shown).negate()));

  // Its near side is what is seen: how much of it the sunlight crossed to there
  const near = miss.sub(
    direction.mul(sqrt(max(float(2.25).sub(missSquare), 0))),
  );
  const crossed = smoothstep(
    -2,
    2,
    dot(near, sunView as unknown as Vector3Node).negate(),
  ).mul(sun.w);
  const light = sun.xyz.mul(exp(crossed.negate())).add(sky.xyz);

  const material = createPremultipliedMaterial("TirePuffMaterial");

  material.vertexNode = position;
  material.fragmentNode = vec4(light.mul(alpha), alpha);

  return material;
};
