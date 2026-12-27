import { PointLight } from "three";
import type { Countermeasures } from "./Countermeasures";
import type { Burning } from "./countermeasuresState";
import { scratchOrigin, scratchMatrix } from "./scratch";

/**
 * Three's lights for the brightest flares: a fixed pool, always visible.
 * A light shown or hidden changes the scene's lights, and every material
 * recompiles for it; one at no intensity costs nothing
 * @internal
 */
export const buildLights = (countermeasures: Countermeasures) => {
  for (const light of countermeasures._lights) {
    light.removeFromParent();
    light.dispose();
  }

  countermeasures._lights = [];

  for (let index = 0; index < countermeasures._quality.lights; index++) {
    const light = new PointLight(0xffffff, 0, 0, 2);

    light.name = "CountermeasuresLight";
    light.color.setRGB(...countermeasures._color);
    countermeasures._lights.push(light);
    countermeasures.group.add(light);
  }
};

/**
 * Hang three's lights on the brightest flares
 * @internal
 */
export const placeLights = (countermeasures: Countermeasures) => {
  const lights = countermeasures._lights;

  if (lights.length === 0) return;

  pickBrightest(countermeasures);

  scratchOrigin.setFromMatrixPosition(countermeasures.group.matrixWorld);
  scratchMatrix.copy(countermeasures.group.matrixWorld).invert();

  for (let index = 0; index < lights.length; index++) {
    const light = lights[index];
    const flare = countermeasures._picked.at(index);

    if (!flare) {
      light.intensity = 0;
      continue;
    }

    // The scene's lights are set before this frame's draw reads them:
    // put each a frame on, where its flare will be then
    light.position
      .copy(flare.position)
      .addScaledVector(flare.velocity, countermeasures._timer.deltaSeconds)
      .addScaledVector(
        countermeasures._velocity,
        -countermeasures._timer.deltaSeconds,
      )
      .add(scratchOrigin)
      .applyMatrix4(scratchMatrix);
    light.intensity =
      (flare.light.intensityCandelas + flare.light.trailCandelas) *
      countermeasures._look.exposure;
  }
};

/**
 * Pick the brightest flares for the lights, without sorting or allocating:
 * the lights are a handful, and this runs every frame
 */
const pickBrightest = (countermeasures: Countermeasures) => {
  const picked = countermeasures._picked;

  picked.length = 0;

  for (let index = 0; index < countermeasures._lights.length; index++) {
    let found: Burning | undefined;

    for (const flare of countermeasures._burning) {
      if (picked.includes(flare)) continue;
      if (
        !found ||
        flare.light.intensityCandelas > found.light.intensityCandelas
      ) {
        found = flare;
      }
    }

    if (!found) return;
    picked.push(found);
  }
};
