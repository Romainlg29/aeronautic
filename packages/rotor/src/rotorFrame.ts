import {
  glarePixel,
  placeRigid,
  writeSceneFog,
  type FlightValues,
} from "@aeronautic/core";
import {
  Matrix4,
  Vector3,
  type Mesh,
  type Object3D,
  type PerspectiveCamera,
  type Vector2,
} from "three";
import { work } from "./conditions";
import { drawDust } from "./dust/drawDust";
import { stepDust } from "./dust/stepDust";
import type { LookUniforms } from "./drawing/lookUniforms";
import type { Rotor } from "./Rotor";

// Once a frame, however many of its meshes and cameras draw it: the clock,
// the flight, and the dust. See docs/design/rotor.md

/** What of the renderer is read */
type Renderer = {
  info: { frame: number };
  getDrawingBufferSize: (target: Vector2) => Vector2;
};

/** The height is read to the nearest this many metres */
const HEIGHT_STEP_METERS = 0.25;

/** A frame longer than this is a pause: nothing flies on through it */
const LONGEST_STEP_SECONDS = 0.1;

const FLIGHT_FIELDS = [
  "airspeedMetersPerSecond",
  "angleOfAttackRadians",
  "sideslipRadians",
  "loadFactor",
] as const;

const AIR_FIELDS = [
  "altitudeMeters",
  "temperatureOffsetKelvin",
  "relativeHumidity",
] as const;

const hub = new Vector3();
const aft = new Vector3();
const local = new Vector3();
const frame = new Matrix4();

/**
 * Take some of the flight's numbers.
 * @param into Where to
 * @param values The flight
 * @param fields Which
 * @returns Whether any had changed
 * @hot
 */
const take = <Field extends keyof FlightValues>(
  into: Record<Field, number>,
  values: Readonly<Record<Field, number>>,
  fields: readonly Field[],
): boolean => {
  let hasChanged = false;

  for (const field of fields) {
    if (into[field] === values[field]) continue;

    into[field] = values[field];
    hasChanged = true;
  }

  return hasChanged;
};

/** Whether the shared flight changed anything of the rotor's. @hot */
const readFlight = (rotor: Rotor): boolean => {
  const { flight } = rotor;

  if (
    !flight ||
    (flight === rotor._readFrom && flight.version === rotor._readVersion)
  ) {
    return false;
  }

  rotor._readFrom = flight;
  rotor._readVersion = flight.version;

  const hasFlown = take(rotor._flight, flight.values, FLIGHT_FIELDS);
  const hasNewAir = take(rotor._air, flight.values, AIR_FIELDS);

  return hasFlown || hasNewAir;
};

/**
 * Where the hub is, and where its wake strikes: aft of it along the ground.
 * @hot
 */
const readPlace = (rotor: Rotor): boolean => {
  const { group, _footprint: footprint } = rotor;

  frame.multiplyMatrices(group.matrixWorld, rotor._frame);
  hub.setFromMatrixPosition(frame);
  aft.set(1, 0, 0).transformDirection(frame).setY(0);

  if (aft.lengthSq() < 1e-6) aft.set(1, 0, 0);

  rotor._aft.copy(aft.normalize());
  rotor._hub.copy(hub);

  const above = Math.max(hub.y - rotor._ground.groundY, 0);
  const height = Math.round(above / HEIGHT_STEP_METERS) * HEIGHT_STEP_METERS;
  const hasMoved = height !== rotor._heightMeters;

  rotor._heightMeters = height;
  footprint.copy(hub).setY(rotor._ground.groundY);
  rotor._vortexUniforms.height.value = above;

  return hasMoved;
};

/** @hot */
const stepClock = (rotor: Rotor): number => {
  const now = performance.now();
  const last = rotor._lastMilliseconds;
  const seconds = last >= 0 ? (now - last) / 1000 : 0;

  rotor._lastMilliseconds = now;

  return Math.min(Math.max(seconds, 0), LONGEST_STEP_SECONDS) * rotor.timeScale;
};

/**
 * Move the rotor on, the first time any of it is drawn in a frame.
 * @hot
 */
const tick = (rotor: Rotor, renderer: Renderer) => {
  if (renderer.info.frame === rotor._frameNumber) return;

  rotor._frameNumber = renderer.info.frame;

  const seconds = stepClock(rotor);
  const speed = Math.abs(rotor._flight.rotorSpeedRadiansPerSecond);
  const hasFlown = readFlight(rotor);
  const hasMoved = readPlace(rotor);

  if (hasFlown || hasMoved) work(rotor);

  rotor._footprint.addScaledVector(rotor._aft, rotor._outwash.aftMeters);
  rotor.azimuthRadians =
    (rotor.azimuthRadians + speed * seconds) % (2 * Math.PI);
  rotor._bladeUniforms.azimuth.value = rotor.azimuthRadians;
  rotor._bladeUniforms.swept.value = speed * rotor._look.shutterSeconds;
  rotor._vortexUniforms.azimuth.value = rotor.azimuthRadians;

  if (!rotor.cloud.visible) return;

  if (seconds > 0) stepDust(rotor, seconds);

  rotor._shade.measure(rotor._cloud, rotor._grainExtinction);
};

/** @hot */
const placeLight = (
  rotor: Rotor,
  uniforms: LookUniforms,
  scene: Object3D,
  camera: PerspectiveCamera,
) => {
  uniforms.sunDirection.value
    .fromArray(rotor._look.sunDirection)
    .transformDirection(camera.matrixWorldInverse);
  writeSceneFog(uniforms.fog, scene);
};

/**
 * What each mesh does just before it is drawn.
 * @param rotor Whose it is
 * @param mesh Which of its meshes
 * @param light The light on it, for the vapor and the dust
 * @returns three's `onBeforeRender`
 * @internal
 */
export const beforeRender =
  (rotor: Rotor, mesh: Mesh, light?: LookUniforms): Mesh["onBeforeRender"] =>
  (given, scene, camera) => {
    const renderer = given as unknown as Renderer;

    tick(rotor, renderer);

    if (light) placeLight(rotor, light, scene, camera as PerspectiveCamera);

    if (mesh === rotor.cloud) {
      drawDust(rotor, camera);

      return;
    }

    placeRigid(mesh, rotor.group, rotor._frame);

    if (mesh === rotor.vortices) {
      rotor._vortexUniforms.pixel.value = glarePixel(
        renderer,
        camera as PerspectiveCamera,
      );
    }
  };

/**
 * Turn a point in the world to the outwash's own axes.
 * @param rotor Whose outwash
 * @param world The point
 * @returns A scratch vector: from the ground under the hub, x aft
 * @hot
 * @internal
 */
export const toOutwash = (rotor: Rotor, world: Vector3): Vector3 => {
  const { _aft: along, _hub: from } = rotor;
  const x = world.x - from.x;
  const z = world.z - from.z;

  return local.set(
    x * along.x + z * along.z,
    world.y - rotor._ground.groundY,
    z * along.x - x * along.z,
  );
};
