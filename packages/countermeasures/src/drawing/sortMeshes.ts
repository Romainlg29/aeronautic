import { SeenMiddle } from "@aeronautic/core";
import { Vector3, type Camera } from "three";
import type { Countermeasures } from "../Countermeasures";
import { smokePoint } from "../airborne";

const middle = new SeenMiddle();
const point = new Vector3();
const origin = new Vector3();

/** A trail's or a cloud's share of the middle, metres: all count alike */
const RADIUS_METERS = 1;

/** @hot */
const count = (camera: Camera) => {
  point.add(origin).applyMatrix4(camera.matrixWorldInverse);
  middle.add(point.x, point.y, point.z, RADIUS_METERS);
};

/**
 * Sort the smoke, the chaff and the trails from the middle of what is in the
 * air, so they fall among the other effects as they stand.
 * @param countermeasures Whose they are
 * @param camera The camera
 * @hot
 * @internal
 */
export const sortMeshes = (
  countermeasures: Countermeasures,
  camera: Camera,
) => {
  const { _burning: burning, _clouds: clouds, _smoke: smoke } = countermeasures;

  origin.setFromMatrixPosition(countermeasures.group.matrixWorld);
  middle.begin();

  for (const flare of burning) {
    point.copy(flare.position);
    count(camera);
  }

  for (const trail of smoke) {
    if (trail.count === 0) continue;

    smokePoint(countermeasures, trail, Math.floor(trail.count / 2), point);
    count(camera);
  }

  for (const cloud of clouds) {
    point.copy(cloud.position).add(countermeasures._drift);
    count(camera);
  }

  middle.sort(countermeasures.smoke, camera.matrixWorld);
  middle.sort(countermeasures.clouds, camera.matrixWorld);
  middle.sort(countermeasures.trail, camera.matrixWorld);
};
