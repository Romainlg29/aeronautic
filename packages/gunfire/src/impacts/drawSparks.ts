import { SeenMiddle } from "@aeronautic/core";
import { Vector3, type Object3D, type PerspectiveCamera } from "three";
import {
  beginLight,
  endLight,
  far,
  layLine,
  layVeil,
  near,
} from "../drawing/lightLines";
import type { Renderer } from "../step";
import type { BulletImpacts } from "./BulletImpacts";
import { fleckPath, type Fleck } from "./flecks";
import { stepImpacts } from "./stepImpacts";

const middle = new SeenMiddle();
const view = new Vector3();

/**
 * One light, streaked over its path while the shutter was open, and dimming as
 * it cools.
 * @returns Its candela
 * @hot
 */
const layFleck = (impacts: BulletImpacts, fleck: Fleck): number => {
  const values = impacts._values;
  const age = impacts._timer.timeSeconds - fleck.bornSeconds;
  const open = Math.min(values.shutterSeconds * impacts._filmRate, age);
  const left = 1 - age / fleck.lifeSeconds;
  const candelas = fleck.amount * left * left;

  fleckPath(fleck, fleck.velocity, age - open, near);
  fleckPath(fleck, fleck.velocity, age, far);
  layLine(impacts, impacts._sparkColor, candelas, fleck.sigmaMeters);

  return candelas;
};

/** @hot */
const sortFromFlecks = (impacts: BulletImpacts, camera: PerspectiveCamera) => {
  const { _sparks: sparks } = impacts;

  middle.begin();

  for (let index = 0; index < sparks.count; index++) {
    view
      .copy(sparks.items[index].from)
      .add(impacts._origin)
      .applyMatrix4(camera.matrixWorldInverse);
    middle.add(view.x, view.y, view.z, 1);
  }

  middle.sort(impacts.light, camera.matrixWorld);
};

/**
 * Lay the sparks, the flashes and their glare for this camera, just before
 * they are drawn.
 * @param impacts Whose they are
 * @param renderer The renderer
 * @param scene The scene, for its fog
 * @param camera The camera
 * @hot
 * @internal
 */
export const drawSparks = (
  impacts: BulletImpacts,
  renderer: Renderer,
  scene: Object3D,
  camera: PerspectiveCamera,
) => {
  stepImpacts(impacts, renderer);
  beginLight(renderer, scene, camera);

  if (camera.isPerspectiveCamera) {
    const { _sparks: sparks, _flashes: flashes } = impacts;

    for (let index = 0; index < sparks.count; index++) {
      layFleck(impacts, sparks.items[index]);
    }

    for (let index = 0; index < flashes.count; index++) {
      const candelas = layFleck(impacts, flashes.items[index]);

      layVeil(impacts, camera, impacts._sparkColor, candelas);
    }

    sortFromFlecks(impacts, camera);
  }

  endLight(impacts);
};
