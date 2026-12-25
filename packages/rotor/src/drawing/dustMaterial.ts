import {
  createPremultipliedMaterial,
  gaussianPuff,
  valueNoise,
  type FloatNode,
  type SceneBackdrop,
  type Vector3Node,
  type Vector4Node,
} from "@aeronautic/core";
import {
  attribute,
  Discard,
  dot,
  exp,
  float,
  Fn,
  If,
  max,
  modelViewMatrix,
  varying,
  vec3,
  vec4,
} from "three/tsl";
import type { MeshBasicNodeMaterial } from "three/webgpu";
import { scatterLight, type LookUniforms } from "./lookUniforms";

/** How far out a puff's square is drawn, in widths */
const PUFF_SIGMAS = 2.6;

/** What each puff is given for a frame. @internal */
export const DUST_ATTRIBUTES = ["puffPlace", "puffOptics"] as const;

/**
 * How ragged a puff is where the ray crosses it: eddies half its size and a
 * quarter of it, which turn over with it.
 */
const raggedness = (miss: Vector3Node, seed: FloatNode): FloatNode => {
  const point = miss.add(vec3(seed.mul(97), seed.mul(61), seed.mul(43)));

  // Turned from the noise's own axes, a lattice that would show, and each
  // octave from the other's
  const turned = vec3(
    dot(point, vec3(0.36, 0.48, -0.8)),
    dot(point, vec3(-0.8, 0.6, 0)),
    dot(point, vec3(0.48, 0.64, 0.6)),
  );
  const coarse = valueNoise(turned.mul(1.1) as unknown as Vector3Node);
  const fine = valueNoise(
    turned.zxy.mul(2.7).add(point.mul(0.6)) as unknown as Vector3Node,
  );

  return coarse.mul(0.65).add(fine.mul(0.35)).smoothstep(0.25, 0.8).mul(2);
};

/**
 * What the dust and the spray are drawn with.
 * @param uniforms The light on it
 * @param backdrop The opaque scene, if drawn in a pass of its own
 * @returns The material
 * @internal
 */
export const createDustMaterial = (
  uniforms: LookUniforms,
  backdrop?: SceneBackdrop,
): MeshBasicNodeMaterial => {
  const place = attribute("puffPlace", "vec4") as unknown as Vector4Node;
  const optics = attribute("puffOptics", "vec4") as unknown as Vector4Node;
  const center = modelViewMatrix.mul(vec4(place.xyz, 1))
    .xyz as unknown as Vector3Node;
  const { position, miss, missSquare, sigma, shown } = gaussianPuff({
    center,
    sigma: max(place.w, 1e-3) as unknown as FloatNode,
    reachSigmas: PUFF_SIGMAS,
    backdrop,
  });
  const color = varying(
    scatterLight(
      uniforms,
      center,
      optics.y as unknown as FloatNode,
      optics.w as unknown as FloatNode,
    ),
  );
  const extinction = varying(optics.x) as unknown as FloatNode;
  const seed = varying(optics.z) as unknown as FloatNode;

  const material = createPremultipliedMaterial("RotorDustMaterial");

  material.vertexNode = position;
  material.colorNode = Fn(() => {
    const isOutside = missSquare.greaterThan(PUFF_SIGMAS * PUFF_SIGMAS);

    If(isOutside.or(extinction.lessThanEqual(1e-9)), () => {
      Discard();
    });

    // Down to nothing at the square's edge, where a Gaussian is not yet
    const edge = Math.exp((-PUFF_SIGMAS * PUFF_SIGMAS) / 2);
    const depth = extinction
      .div(sigma.mul(sigma).mul(2 * Math.PI))
      .mul(exp(missSquare.mul(-0.5)).sub(edge))
      .mul(shown)
      .mul(raggedness(miss, seed));
    const stopped = float(1).sub(exp(depth.negate())).toVar();

    If(stopped.lessThan(1e-3), () => {
      Discard();
    });

    return vec4(color.mul(stopped), stopped);
  })();

  return material;
};
