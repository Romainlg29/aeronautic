import type { FloatNode, Vector3Node } from "@aeronautic/core";
import { dot, exp, float, max, normalize, pow, sqrt } from "three/tsl";
import type { ContrailUniforms } from "./contrailUniforms";
import { erf, type PuffNodes } from "./puffNodes";

// Ice is white: crystals a micron or more across scatter every colour alike
// and absorb none of it, as alumina does nearly; soot takes its share. A contrail is the sun's light scattered once, mostly
// forward, that light scattered again, and the sky's and the ground's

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
  const asymmetry2 = asymmetry.mul(asymmetry);

  return asymmetry2
    .oneMinus()
    .div(
      pow(max(asymmetry2.add(1).sub(asymmetry.mul(cosine).mul(2)), 1e-4), 1.5),
    )
    .div(4 * Math.PI);
};

/**
 * How much plume the sunlight crossed to reach a puff: the trail's own mean,
 * summed along the sun's ray from there. A thick young trail is lit on one
 * side and in its own shadow on the other.
 * @param puff The puff
 * @param centre Where it is
 * @param sunRay Which way the sunlight comes from
 * @returns The depth to it, and right through the trail
 */
const sunDepth = (
  { axis, axisPoint, sigma, extinction }: PuffNodes,
  centre: Vector3Node,
  sunRay: Vector3Node,
) => {
  const along = dot(sunRay, axis);
  const cross2 = max(float(1).sub(along.mul(along)), 1e-4);
  const cross = sqrt(cross2);
  const through = extinction.div(sigma.mul(Math.sqrt(2 * Math.PI)).mul(cross));
  const fromAxis = centre.sub(axisPoint);
  const across = fromAxis.sub(axis.mul(dot(fromAxis, axis)));
  const sunAcross = sunRay.sub(axis.mul(along));
  const closest = dot(across, sunAcross).negate().div(cross2);
  const miss = across.add(sunAcross.mul(closest));
  const reached = through
    .mul(exp(dot(miss, miss).div(sigma.mul(sigma).mul(2)).negate()))
    .mul(
      float(1)
        .add(erf(closest.mul(cross).div(sigma.mul(Math.SQRT2))))
        .mul(0.5),
    );

  return { reached, through };
};

/**
 * The light a puff scatters to the camera, for what of it is stopped.
 * @param puff The puff
 * @param centre Where it is
 * @param uniforms The light, and the camera
 * @returns The radiance
 * @internal
 */
export const lightPuff = (
  puff: PuffNodes,
  centre: Vector3Node,
  uniforms: ContrailUniforms,
): Vector3Node => {
  const camera = uniforms.camera as unknown as Vector3Node;
  const sunRay = uniforms.sunDirection as unknown as Vector3Node;
  const sun = uniforms.sun as unknown as Vector3Node;
  const { reached, through } = sunDepth(puff, centre, sunRay);
  const cosine = dot(normalize(centre.sub(camera)), sunRay);

  // Scattered once, from the sunlight that got there; and the light the
  // plume scattered, scattered again, with no direction left in it
  const single = sun
    .mul(henyeyGreenstein(cosine, uniforms.anisotropy as unknown as FloatNode))
    .mul(exp(reached.negate()));
  const kept = puff.absorbed.oneMinus();
  const multiple = sun
    .mul(float(1).sub(exp(through.negate())))
    .mul(kept)
    .div(4 * Math.PI);

  return single
    .add(multiple)
    .add(uniforms.sky as unknown as Vector3Node)
    .mul(kept)
    .mul(uniforms.exposure as unknown as FloatNode);
};
