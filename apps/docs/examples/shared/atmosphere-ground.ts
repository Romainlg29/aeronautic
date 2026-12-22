import type { Atmosphere } from "@earthkit/globe";
import type { AtmosphereCameraNodes } from "@earthkit/globe/atmosphere";
import { float, If, select, vec3 } from "three/tsl";
import type { Node } from "three/webgpu";
import { PARAMETERS } from "./atmosphere-units";

const BOTTOM_RADIUS_KILOMETERS = PARAMETERS.bottomRadiusMeters / 1000;

/** How far along a ray the ground is, in kilometres, and whether it is hit. */
const groundHit = (camera: AtmosphereCameraNodes, direction: Node<"vec3">) => {
  const eye = camera.atmospherePosition;
  const altitude = eye.length().sub(BOTTOM_RADIUS_KILOMETERS).max(1e-3);
  const along = eye.dot(camera.directionRotation.mul(direction)).toConst();

  // |eye|² - R², from the altitude: a float loses it between the squares
  const power = altitude.mul(altitude.add(2 * BOTTOM_RADIUS_KILOMETERS));
  const discriminant = along.mul(along).sub(power).toConst();

  return {
    distance: along.negate().sub(discriminant.max(0).sqrt()).toConst(),
    isGround: discriminant.greaterThan(0).and(along.lessThan(0)),
  };
};

/**
 * The bare ground under the scene, seen through the air: its albedo under the
 * sun and the sky there. Earthkit leaves the ground to the globe's terrain,
 * and these scenes have none. Call it inside a `Fn`.
 * @returns What it adds to the sky's own radiance, which has the air's
 */
export const groundRadiance = (
  { context }: Atmosphere,
  camera: AtmosphereCameraNodes,
  direction: Node<"vec3">,
): Node<"vec3"> => {
  const { distance, isGround } = groundHit(camera, direction);
  const radiance = vec3(0).toVar();

  If(isGround.and(context.texturesReady.greaterThan(0.5)), () => {
    const point = camera.positionKilometers.add(direction.mul(distance));
    const up = context.ellipsoidNormal(point).toConst();
    const { sun, sky } = context.getSunAndSkyIlluminance(point);
    const air = context.getAerialPerspective(camera, direction, distance);

    radiance.assign(
      vec3(PARAMETERS.groundAlbedo)
        .mul(sun.mul(up.dot(context.sunDirection).max(0)).add(sky))
        .div(Math.PI)
        .mul(air.transmittance),
    );
  });

  // The sky that stands in while the tables load has a ground of its own
  const standIn = context.standInSky?.share ?? float(0);

  return select(standIn.lessThan(1), radiance.mul(standIn.oneMinus()), vec3(0));
};
