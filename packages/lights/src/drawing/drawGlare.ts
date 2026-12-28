import {
  glareLaid,
  glareRadius,
  hideGlare,
  layGlare,
  testHeadsetDepth,
  type GlareLight,
} from "@aeronautic/core";
import type { Object3D, PerspectiveCamera, Vector3 } from "three";
import type { Lights } from "../Lights";
import { beamIntensity } from "../beam";
import { FLOOR, writeAir } from "../conditions";
import { ANTICOLLISION_VERTICAL } from "../flash";
import { tick } from "../lightsFrame";
import { navigationIntensity, piecewise } from "../navigation";
import type { PlacedBeam, Renderer } from "../placed";
import { LENS_METERS, mountPosition, placeAxes, placeBeam } from "../placement";
import { scratchPosition, scratchRgb, scratchVector, sight } from "../scratch";

const DEGREES_PER_RADIAN = 180 / Math.PI;

/** The glare being laid: one at a time, so no light allocates */
const glare: GlareLight = {
  view: sight.view,
  rgb: scratchRgb,
  core: 0,
  coreLuminance: 0,
  radius: 0,
  bias: 0,
};

/** Which way the camera is from a light, in the aircraft's axes, degrees */
const bearing = { azimuth: 0, elevation: 0 };

/**
 * Find which way the camera is: azimuth from dead ahead, to the left.
 * @param lights Whose axes
 * @param direction The way to the camera, in the world
 * @hot
 */
const takeBearing = (lights: Lights, direction: Vector3) => {
  const up = Math.min(Math.max(direction.dot(lights._up), -1), 1);

  bearing.elevation = Math.asin(up) * DEGREES_PER_RADIAN;
  bearing.azimuth =
    Math.atan2(direction.dot(lights._left), -direction.dot(lights._aft)) *
    DEGREES_PER_RADIAN;
};

/** @hot */
const beamTowards = (
  lights: Lights,
  beam: PlacedBeam,
  direction: Vector3,
): number => {
  if (!beam.isLit) return 0;

  placeBeam(lights, beam);

  return beamIntensity(
    beam.lamp,
    direction.dot(beam.across),
    direction.dot(beam.up),
    direction.dot(beam.along),
  );
};

/**
 * How much light a light sends towards the camera now.
 * @param lights Whose it is
 * @param index Which light, navigation first, then flashes, then beams
 * @param position Where the light is in the world
 * @returns Candela
 * @hot
 */
const intensityTowards = (
  lights: Lights,
  index: number,
  position: Vector3,
): number => {
  const direction = scratchVector.subVectors(sight.camera, position);
  const navigation = lights._navigationLights.length;
  const flashes = navigation + lights._flashLights.length;

  direction.divideScalar(Math.max(direction.length(), 1e-6));

  if (index >= flashes) {
    return beamTowards(lights, lights._beamLights[index - flashes], direction);
  }

  takeBearing(lights, direction);

  if (index >= navigation) {
    const flash = lights._flashLights[index - navigation];

    return (
      flash.effectiveCandelas *
      piecewise(ANTICOLLISION_VERTICAL, Math.abs(bearing.elevation)) *
      flash.level
    );
  }

  const light = lights._navigationLights[index];

  return light.on
    ? navigationIntensity(light.side, bearing.azimuth, bearing.elevation, light)
    : 0;
};

/**
 * What is faint on screen moves with the camera's exposure: the beams reach
 * as far as they still show.
 * @param lights Whose they are
 * @param renderer The renderer
 */
const followExposure = (lights: Lights, renderer: Renderer) => {
  const display = Math.max(renderer.toneMappingExposure ?? 1, 1e-12);

  if (Math.abs(display / lights._display - 1) <= 0.1) return;

  lights._display = display;
  writeAir(lights);
};

/**
 * Lay every light's glare for this camera, just before it is drawn.
 * @param lights Whose it is
 * @param renderer The renderer
 * @param scene The scene, for its fog
 * @param camera The camera
 * @hot
 * @internal
 */
export const drawGlare = (
  lights: Lights,
  renderer: Renderer,
  scene: Object3D,
  camera: PerspectiveCamera,
) => {
  testHeadsetDepth(lights.glare.material, camera, lights._backdrop);
  tick(lights, renderer);
  followExposure(lights, renderer);

  const geometry = lights.glare.geometry;
  const allLights = lights._allLights;

  if (!camera.isPerspectiveCamera || allLights.length === 0) {
    geometry.setDrawRange(0, 0);

    return;
  }

  placeAxes(lights);
  sight.from(renderer, scene, camera);

  // Its own disc: 0.1°, or a pixel if that is wider, carrying what the eye
  // does not scatter
  glare.core = Math.max(0.1 / DEGREES_PER_RADIAN, sight.pixelRadians);
  glare.coreLuminance =
    (1 - lights._scattered) / (2 * Math.PI * (1 - Math.cos(glare.core)));

  const floor = FLOOR / Math.max(renderer.toneMappingExposure ?? 1, 1e-12);

  for (let index = 0; index < allLights.length; index++) {
    const light = allLights[index];
    const world = mountPosition(lights, light.at, scratchPosition);

    sight.to(world, lights._extinction);

    const brightest = sight.illuminance(
      light.color,
      intensityTowards(lights, index, world) * lights._look.exposure,
      scratchRgb,
    );

    if (!(brightest > 0)) {
      hideGlare(geometry, index);
      continue;
    }

    glare.radius =
      glareRadius(brightest, floor, lights._look) / DEGREES_PER_RADIAN;
    glare.bias = LENS_METERS + 2 * sight.pixelRadians * sight.distanceMeters;
    layGlare(geometry, index, camera, glare);
  }

  glareLaid(geometry, allLights.length);
};
