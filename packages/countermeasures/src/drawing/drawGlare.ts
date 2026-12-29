import {
  glareLaid,
  glareRadius,
  hideGlare,
  layGlare,
  type GlareLight,
} from "@aeronautic/core";
import type { Object3D, PerspectiveCamera } from "three";
import type { Countermeasures } from "../Countermeasures";
import type { Renderer } from "../countermeasuresState";
import { tick } from "../flightStep";
import { drawNothing } from "../laidGeometry";
import { scratchOrigin, scratchRgb, scratchWorld, sight } from "../scratch";

/** The faintest luminance worth drawing, on the display: 10 bits' step */
const FLOOR = 1 / 1024;

const RADIANS_PER_DEGREE = Math.PI / 180;

/** The glare being laid: one at a time, so no flare allocates */
const light: GlareLight = {
  view: sight.view,
  rgb: scratchRgb,
  core: 0,
  coreLuminance: 0,
  radius: 0,
  bias: 0,
};

/**
 * Lay every flare's glare for this camera, just before it is drawn.
 * @param countermeasures Whose it is
 * @param renderer The renderer
 * @param scene The scene, for its fog
 * @param camera The camera
 * @hot
 * @internal
 */
export const drawGlare = (
  countermeasures: Countermeasures,
  renderer: Renderer,
  scene: Object3D,
  camera: PerspectiveCamera,
) => {
  tick(countermeasures, renderer);

  const geometry = countermeasures.glare.geometry;
  const burning = countermeasures._burning;

  if (!camera.isPerspectiveCamera || burning.length === 0) {
    drawNothing(geometry);

    return;
  }

  // In the scene's units, through the camera's exposure
  const floor = FLOOR / Math.max(renderer.toneMappingExposure ?? 1, 1e-12);
  const exposure = countermeasures._look.exposure;

  sight.from(renderer, scene, camera);
  scratchOrigin.setFromMatrixPosition(countermeasures.group.matrixWorld);

  for (let index = 0; index < burning.length; index++) {
    const flare = burning[index];

    sight.to(
      scratchWorld.copy(flare.position).add(scratchOrigin),
      countermeasures._extinction,
    );

    const brightest = sight.illuminance(
      countermeasures._color,
      flare.light.intensityCandelas * exposure,
      scratchRgb,
    );

    if (!(brightest > 0)) {
      hideGlare(geometry, index);
      continue;
    }

    // The flame's own disc, or 0.1° or a pixel if that is wider, carrying
    // what the eye does not scatter
    light.core = Math.max(
      Math.atan(
        (flare.light.radiusMeters * Math.sqrt(flare.strength)) /
          sight.distanceMeters,
      ),
      0.1 * RADIANS_PER_DEGREE,
      sight.pixelRadians,
    );
    light.coreLuminance =
      (1 - countermeasures._scattered) /
      (2 * Math.PI * (1 - Math.cos(light.core)));
    light.radius = Math.max(
      glareRadius(brightest, floor, countermeasures._look) * RADIANS_PER_DEGREE,
      light.core,
    );
    light.bias =
      flare.light.radiusMeters + 2 * sight.pixelRadians * sight.distanceMeters;

    layGlare(geometry, index, camera, light);
  }

  glareLaid(geometry, burning.length);
};
