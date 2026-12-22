import type { FloatNode, Vector3Node } from "@aeronautic/core";
import { dot, exp, max, pow } from "three/tsl";
import type { VaporMaterialNodes } from "./materialNodes";

/**
 * How much light that scatters more than once adds. A thick cloud's single
 * scattering is about an eighth of a white wall's; this stands in for the
 * rest, with the isotropic half of the phase function.
 */
const MULTIPLE_SCATTERING = 4;

/** The isotropic share: multiple scattering smears the forward peak */
const ISOTROPIC_SHARE = 0.5;

/** How much less a cloud dims it than the direct beam: it goes round too */
const MULTIPLE_SHADE = 0.25;

/**
 * The light reaching the vapour, per unit of scattering.
 * @internal
 */
export type VaporLight = {
  /** The droplets' forward peak, which a cloud in the way blocks */
  sunSingle: Vector3Node;

  /** What has scattered many times, which diffuses round it */
  sunMultiple: Vector3Node;
  sky: Vector3Node;
  sunDirection: Vector3Node;
};

/**
 * Henyey and Greenstein's phase function.
 * @param cosine The cosine of the scattering angle
 * @param asymmetry The anisotropy
 * @returns The phase, per steradian
 */
const henyeyGreenstein = (
  cosine: FloatNode,
  asymmetry: FloatNode,
): FloatNode => {
  const g2 = asymmetry.mul(asymmetry);

  return g2
    .oneMinus()
    .div(pow(max(g2.add(1).sub(asymmetry.mul(cosine).mul(2)), 1e-4), 1.5))
    .div(4 * Math.PI);
};

/**
 * Read the light, the same for every sample along a ray.
 * @param nodes The material's uniforms
 * @param direction Which way the ray looks
 * @returns The light
 * @internal
 */
export const readLight = (
  nodes: VaporMaterialNodes,
  direction: Vector3Node,
): VaporLight => {
  const cosine = dot(direction, nodes.sunDirection);
  const sun = nodes.sun.mul(MULTIPLE_SCATTERING);

  return {
    sunSingle: sun
      .mul(henyeyGreenstein(cosine, nodes.anisotropy))
      .mul(1 - ISOTROPIC_SHARE)
      .toVar(),
    sunMultiple: sun.mul(ISOTROPIC_SHARE / (4 * Math.PI)).toVar(),
    sky: nodes.sky.toVar(),
    sunDirection: nodes.sunDirection.toVar(),
  };
};

/**
 * What a sample scatters towards the camera, behind so much cloud.
 * @param light The light
 * @param shade The optical depth between it and the sun
 * @returns The light scattered, per unit stopped
 * @internal
 */
export const scatteredLight = (
  light: VaporLight,
  shade: FloatNode,
): Vector3Node =>
  light.sunSingle
    .mul(exp(shade.negate()))
    .add(light.sunMultiple.mul(exp(shade.mul(-MULTIPLE_SHADE))))
    .add(light.sky);
