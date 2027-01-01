import {
  placeRigid,
  testHeadsetDepth,
  writeSceneFog,
  type FlightValues,
} from "@aeronautic/core";
import type { Camera, Object3D } from "three";
import type { Contrails } from "./Contrails";
import {
  scratchInverse,
  scratchPosition,
  scratchRotation,
  scratchScale,
} from "./contrailsScratch";
import { work } from "./plumeState";
import { sortTrails } from "./sortTrails";
import { layTrails } from "./trailLaying";

/**
 * A shared flight's altitude is read to the nearest this many metres, so a
 * climb does not work the plume out again every frame
 */
const FLIGHT_ALTITUDE_STEP_METERS = 10;

const FLIGHT_FIELDS = [
  "airspeedMetersPerSecond",
  "angleOfAttackRadians",
  "sideslipRadians",
  "loadFactor",
  "throttle",
] as const;

const AIR_FIELDS = ["temperatureOffsetKelvin", "relativeHumidity"] as const;

/**
 * Take what the trails are drawn from off a shared flight.
 * @param contrails Whose they are
 * @param values The flight
 * @returns Whether any of it changed: a stick or the gear moved leaves the
 *   physics as it was
 * @hot
 */
const readValues = (
  contrails: Contrails,
  values: Readonly<FlightValues>,
): boolean => {
  const { _flight: flight, _air: air } = contrails;
  const altitudeMeters =
    Math.round(values.altitudeMeters / FLIGHT_ALTITUDE_STEP_METERS) *
    FLIGHT_ALTITUDE_STEP_METERS;
  let hasChanged = air.altitudeMeters !== altitudeMeters;

  air.altitudeMeters = altitudeMeters;

  for (const field of FLIGHT_FIELDS) {
    hasChanged ||= flight[field] !== values[field];
    flight[field] = values[field];
  }

  for (const field of AIR_FIELDS) {
    hasChanged ||= air[field] !== values[field];
    air[field] = values[field];
  }

  return hasChanged;
};

/** @hot */
const readFlight = (contrails: Contrails) => {
  const { flight } = contrails;

  if (
    !flight ||
    (flight === contrails._readFrom &&
      flight.version === contrails._readVersion)
  ) {
    return;
  }

  contrails._readFrom = flight;
  contrails._readVersion = flight.version;

  if (readValues(contrails, flight.values)) work(contrails);
};

/**
 * Fly the frame just past, and lay the trails.
 * @param contrails Whose they are
 * @hot
 */
const stepClock = (contrails: Contrails) => {
  contrails.mesh.matrixWorld.decompose(
    scratchPosition,
    scratchRotation,
    scratchScale,
  );
  contrails._history.advance(
    contrails._timer.step(contrails.timeScale),
    scratchRotation,
    contrails._trailFlight,
    contrails._lengthSeconds,
  );
  layTrails(contrails);
};

/**
 * Follow the aircraft and the camera, just before the mesh is drawn.
 * @param contrails Whose it is
 * @param renderer The renderer drawing it
 * @param scene The scene it is drawn in, for its fog
 * @param camera The camera it is drawn from
 * @hot
 * @internal
 */
export const follow = (
  contrails: Contrails,
  renderer: { info: { frame: number } },
  scene: Object3D,
  camera: Camera,
) => {
  const { uniforms, mesh } = contrails;

  testHeadsetDepth(mesh.material, camera, contrails._backdrop);
  placeRigid(contrails.mesh, contrails.object, contrails._frame);
  scratchInverse.copy(mesh.matrixWorld).invert();
  uniforms.camera.value
    .setFromMatrixPosition(camera.matrixWorld)
    .applyMatrix4(scratchInverse);
  uniforms.sunDirection.value
    .fromArray(contrails._look.sunDirection)
    .transformDirection(scratchInverse);
  writeSceneFog(uniforms.fog, scene);

  // The clock, once a frame however many cameras draw it
  if (renderer.info.frame !== contrails._frameNumber) {
    contrails._frameNumber = renderer.info.frame;
    readFlight(contrails);
    stepClock(contrails);
  }

  sortTrails(contrails, camera);
};
