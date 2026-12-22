import { skyEnvironment } from "@takram/three-atmosphere/webgpu";
import {
  cameraProjectionMatrixInverse,
  cameraWorldMatrix,
  Fn,
  positionGeometry,
  select,
  vec2,
  vec3,
  vec4,
} from "three/tsl";
import type { Node } from "three/webgpu";
import {
  airBetween,
  type SceneAtmosphereContext,
  splitIlluminance,
} from "./takram-nodes";

/** The ray of the environment cube's face, from its clip space, on the earth. */
const environmentRay = (atmosphere: SceneAtmosphereContext) => {
  const eyeRay = cameraProjectionMatrixInverse.mul(
    vec4(positionGeometry.xy, 0, 1),
  ).xyz;
  const worldRay = cameraWorldMatrix.mul(vec4(eyeRay, 0)).xyz;

  return atmosphere.matrixWorldToECEF
    .mul(vec4(worldRay, 0))
    .xyz.toVertexStage()
    .normalize();
};

/** Where a ray from the camera meets the ground, in the atmosphere's units. */
const groundHit = (atmosphere: SceneAtmosphereContext) => {
  const { bottomRadius } = atmosphere.parametersNode;
  const ray = environmentRay(atmosphere).toConst();
  const eye = atmosphere.cameraPositionUnit
    .add(atmosphere.altitudeCorrectionUnit)
    .toConst();
  const along = eye.dot(ray).toConst();
  const discriminant = along
    .mul(along)
    .sub(eye.dot(eye))
    .add(bottomRadius.mul(bottomRadius))
    .toConst();
  const distance = along.negate().sub(discriminant.max(0).sqrt());

  return {
    eye,
    point: eye.add(ray.mul(distance)).toConst(),
    isGround: discriminant.greaterThanEqual(0).and(distance.greaterThan(0)),
  };
};

/**
 * The ground under the scene, lit as takram's aerial perspective lights a
 * surface: its albedo under the sun and the sky there, through the air between.
 */
const litGround = (atmosphere: SceneAtmosphereContext) =>
  Fn(() => {
    const { eye, point, isGround } = groundHit(atmosphere);
    const towardSun = atmosphere.sunDirectionECEF;
    const light = splitIlluminance(
      point,
      point.normalize(),
      towardSun,
    ).toConst();
    const air = airBetween(eye, point, vec2(0), towardSun);
    const luminance = atmosphere.parametersNode.groundAlbedo
      .mul(light.get("direct").add(light.get("indirect")))
      .div(Math.PI)
      .mul(air.get("transmittance"));

    return select(isGround, luminance, vec3(0));
  })();

/**
 * What metal and paint reflect: takram's sky round the scene, without the sun,
 * and the ground under it, which takram leaves near black.
 * @returns The scene's environment node, and how to free it
 */
export const createEnvironment = (atmosphere: SceneAtmosphereContext) => {
  const environment = skyEnvironment();
  const sky = environment.skyNode;

  environment.skyNode = (sky as unknown as Node<"vec3">).add(
    litGround(atmosphere),
  ) as unknown as typeof sky;

  return {
    node: environment as unknown as Node<"vec3">,
    dispose: () => {
      environment.dispose();
      sky.dispose();
    },
  };
};
