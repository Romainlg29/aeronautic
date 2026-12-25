import { henyeyGreenstein, SeenMiddle, SightLine } from "@aeronautic/core";
import { Vector3, type Object3D, type PerspectiveCamera } from "three";
import type { Gunfire } from "../Gunfire";
import { layEnd, layLight, linesLaid } from "../lines";
import type { SmokeLength } from "../shots";
import { smokeWidth } from "../smoke";
import { step, type Renderer } from "../step";

/** How much of the light the smoke sends on forward: Henyey and Greenstein's */
const FORWARD = 0.6;

const sight = new SightLine();
const middle = new SeenMiddle();
const point = new Vector3();
const sun = new Vector3();
const color: [number, number, number] = [0, 0, 0];

/** @hot */
const layPoint = (
  gunfire: Gunfire,
  line: number,
  at: Vector3,
  bornSeconds: number,
) => {
  point.copy(at).add(gunfire._drift).add(gunfire._origin);
  sight.to(point, gunfire._extinction);

  const { view } = sight;
  const sigma = Math.max(
    smokeWidth(gunfire, bornSeconds),
    sight.pixelRadians * sight.distanceMeters,
  );

  layEnd(gunfire.smoke.geometry, line, view, sigma);
  middle.add(view.x, view.y, view.z, sigma);
};

/**
 * The sun's and the sky's light the smoke sends to the eye.
 * @hot
 */
const lightSmoke = (gunfire: Gunfire) => {
  const values = gunfire._values;

  // The cosine the sun's light turns through on its way to the camera
  const cosine =
    point.sub(sight.camera).dot(sun) / Math.max(sight.distanceMeters, 1e-3);
  const phase = henyeyGreenstein(cosine, FORWARD);

  for (let channel = 0; channel < 3; channel++) {
    color[channel] =
      values.smokeAlbedo *
      sight.transmission[channel] *
      sight.kept *
      (values.sunColor[channel] * values.sunIntensity * phase +
        values.skyColor[channel] * values.skyIntensity);
  }
};

/** @hot */
const drawLength = (gunfire: Gunfire, index: number, smoke: SmokeLength) => {
  layPoint(gunfire, index * 2, smoke.from, smoke.fromSeconds);
  layPoint(gunfire, index * 2 + 1, smoke.to, smoke.toSeconds);
  lightSmoke(gunfire);
  layLight(
    gunfire.smoke.geometry,
    index,
    color,
    smoke.squareMeters * sight.meanTransmission,
  );
};

/**
 * Sort the smoke and the light from the middle of the smoke and the muzzles.
 * @hot
 */
const sortMeshes = (gunfire: Gunfire, camera: PerspectiveCamera) => {
  const { smokeRadiusMeters } = gunfire._values;

  for (const gun of gunfire._guns) {
    point
      .copy(gun.position)
      .add(gunfire._origin)
      .applyMatrix4(camera.matrixWorldInverse);
    middle.add(point.x, point.y, point.z, smokeRadiusMeters);
  }

  middle.sort(gunfire.smoke, camera.matrixWorld);
  middle.sort(gunfire.light, camera.matrixWorld);
};

/**
 * Lay the smoke for this camera, just before it is drawn.
 * @param gunfire Whose it is
 * @param renderer The renderer
 * @param scene The scene, for its fog
 * @param camera The camera
 * @hot
 * @internal
 */
export const drawSmoke = (
  gunfire: Gunfire,
  renderer: Renderer,
  scene: Object3D,
  camera: PerspectiveCamera,
) => {
  step(gunfire, renderer);

  const { _smoke: smoke } = gunfire;
  const count = camera.isPerspectiveCamera ? smoke.count : 0;

  if (count > 0) {
    sight.from(renderer, scene, camera);
    sun.fromArray(gunfire._values.sunDirection).normalize();
  }

  middle.begin();

  for (let index = 0; index < count; index++) {
    drawLength(gunfire, index, smoke.items[index]);
  }

  sortMeshes(gunfire, camera);

  linesLaid(gunfire.smoke.geometry, count);
};
