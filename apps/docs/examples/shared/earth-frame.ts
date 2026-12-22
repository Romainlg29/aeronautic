import { degreesToRadians } from "@aeronautic/core";
import { getSunDirectionECEF } from "@earthkit/globe/atmosphere";
import { type Matrix4, PerspectiveCamera, Vector3 } from "three";
import { PARAMETERS } from "./atmosphere-units";

/** How high the scene's origin is, and where the sun is over it. */
export type AtmospherePlace = {
  sunElevationDegrees: number;

  /** Round the horizon, from +X towards +Z */
  sunAzimuthDegrees: number;
  altitudeMeters: number;
};

/** A new moon: it is never up once the sun is down. */
export const DATE = new Date("2026-12-09T12:00:00Z");

const POLE = new Vector3(0, 0, 1);

const sun = new Vector3();
const axis = new Vector3();
const up = new Vector3();
const across = new Vector3();
const forward = new Vector3();
const right = new Vector3();
const position = new Vector3();
const radiiSquared = PARAMETERS.ellipsoidRadiiMeters
  .clone()
  .multiply(PARAMETERS.ellipsoidRadiiMeters);

/**
 * Stands the scene on the earth where the sun of `DATE` is as high as asked,
 * turned so that it is where asked round the horizon too. Earthkit's sun is
 * the date's, so the place moves instead of the sun.
 * @param place The sun over the scene, and the scene's altitude
 * @param worldToEarth Receives the scene's frame in ECEF, +Y up
 * @hot
 */
export const placeUnderSun = (
  place: AtmospherePlace,
  worldToEarth: Matrix4,
) => {
  const azimuth = degreesToRadians(place.sunAzimuthDegrees);
  const zenithAngle = degreesToRadians(90 - place.sunElevationDegrees);

  getSunDirectionECEF(DATE, sun);
  axis.copy(POLE).projectOnPlane(sun).normalize();
  up.copy(sun).applyAxisAngle(axis, zenithAngle);

  // Level, towards the sun and to its right
  across.crossVectors(up, axis);
  position.crossVectors(across, up);

  forward
    .copy(across)
    .multiplyScalar(Math.cos(azimuth))
    .addScaledVector(position, -Math.sin(azimuth));
  right.crossVectors(forward, up);

  // The point of the ellipsoid whose normal is up, then the altitude over it
  position.copy(up).multiply(radiiSquared);
  position.divideScalar(Math.sqrt(position.dot(up)));
  position.addScaledVector(up, place.altitudeMeters);

  worldToEarth.makeBasis(forward, up, right).setPosition(position);
};

/**
 * The scene's camera as the earth sees it. Earthkit works in ECEF, 6.4 million
 * metres from its origin: the scene stays round its own, where a float is
 * precise, and only this camera goes there.
 */
export class EarthCamera extends PerspectiveCamera {
  constructor() {
    super();
    this.matrixAutoUpdate = false;
  }

  /**
   * Follows the scene's camera.
   * @hot
   */
  follow(camera: PerspectiveCamera, worldToEarth: Matrix4) {
    camera.updateMatrixWorld();
    this.fov = camera.fov;
    this.zoom = camera.zoom;
    this.near = camera.near;
    this.far = camera.far;
    this.projectionMatrix.copy(camera.projectionMatrix);
    this.projectionMatrixInverse.copy(camera.projectionMatrixInverse);
    this.matrix.multiplyMatrices(worldToEarth, camera.matrixWorld);
    this.updateMatrixWorld(true);
  }
}
