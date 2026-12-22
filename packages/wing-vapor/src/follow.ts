import { placeRigid, writeSceneFog } from "@aeronautic/core";
import {
  Matrix4,
  Quaternion,
  Vector3,
  type Camera,
  type Object3D,
} from "three";
import type { WingVapor } from "./WingVapor";
import { refresh } from "./refresh";
import { budget } from "./stepBudget";
import { writeVaporBounds } from "./vaporUniforms";

/**
 * The condensation table is rebuilt for every change of the air, so a shared
 * flight's altitude is read to the nearest this many metres
 */
const FLIGHT_ALTITUDE_STEP_METERS = 10;

/**
 * The longest a frame may advance the noise's clock, so a tab coming back
 * does not jump the patches a kilometre downstream
 */
const MAX_DELTA_SECONDS = 0.1;

/**
 * How long the measured roll rate takes to follow the attitude, so a frame's
 * jitter does not flick the loading from side to side
 */
const ROLL_RESPONSE_SECONDS = 0.15;

const scratchInverse = new Matrix4();
const scratchPosition = new Vector3();
const scratchRotation = new Quaternion();
const scratchScale = new Vector3();
const scratchTurn = new Quaternion();
const stream = { speedMetersPerSecond: 0, cosAlpha: 1, sinAlpha: 0, flowZ: 0 };

/**
 * Take the flight and the day from the shared flight, if there is one and it
 * changed. Written in place: the frame's refresh picks it up.
 * @param vapor Whose it is
 * @hot
 * @internal
 */
export const readFlight = (vapor: WingVapor) => {
  const { flight: source, _flight: flight, _air: air } = vapor;

  if (
    !source ||
    (source === vapor._readFrom && source.version === vapor._readVersion)
  ) {
    return;
  }

  const { values } = source;

  vapor._readFrom = source;
  vapor._readVersion = source.version;
  flight.airspeedMetersPerSecond = values.airspeedMetersPerSecond;
  flight.angleOfAttackRadians = values.angleOfAttackRadians;

  // The flight's sideslip is from the right; the vapour's from +z, the left
  flight.sideslipRadians = 0 - values.sideslipRadians;
  air.altitudeMeters =
    Math.round(values.altitudeMeters / FLIGHT_ALTITUDE_STEP_METERS) *
    FLIGHT_ALTITUDE_STEP_METERS;
  air.temperatureOffsetKelvin = values.temperatureOffsetKelvin;
  air.relativeHumidity = values.relativeHumidity;
};

/**
 * How fast the aircraft rolls, from how its attitude turned since the last
 * frame. A flight that gives its own roll rate keeps it.
 * @hot
 */
const measureRoll = (
  vapor: WingVapor,
  attitude: Quaternion,
  deltaSeconds: number,
) => {
  if (vapor._attitudeSet && deltaSeconds > 1e-4 && deltaSeconds < 1) {
    // The turn since the last frame, in the aircraft's own frame then
    const turn = scratchTurn.copy(vapor._attitude).invert().multiply(attitude);
    const sign = turn.w < 0 ? -1 : 1;

    // About the canonical x, aft: positive puts the +z wing down
    const rate = (2 * Math.atan2(turn.x * sign, turn.w * sign)) / deltaSeconds;
    const share = 1 - Math.exp(-deltaSeconds / ROLL_RESPONSE_SECONDS);

    vapor._rollRate += (rate - vapor._rollRate) * share;
  }

  vapor._attitude.copy(attitude);
  vapor._attitudeSet = true;
};

/**
 * One more frame of flight through the air, and the trails laid back along
 * it, in the frame the aircraft has now.
 * @hot
 */
const stepClock = (vapor: WingVapor) => {
  const { field } = vapor._state;
  const now = performance.now();
  const last = vapor._lastMilliseconds;
  const deltaSeconds = last >= 0 ? ((now - last) / 1000) * vapor.timeScale : 0;

  vapor._lastMilliseconds = now;
  vapor.uniforms.time.value += Math.min(MAX_DELTA_SECONDS, deltaSeconds);
  vapor.mesh.matrixWorld.decompose(
    scratchPosition,
    scratchRotation,
    scratchScale,
  );
  measureRoll(vapor, scratchRotation, deltaSeconds);

  stream.speedMetersPerSecond = field.speedMetersPerSecond;
  stream.cosAlpha = field.cosAlpha;
  stream.sinAlpha = field.sinAlpha;
  stream.flowZ = field.flowZ;
  vapor._history.advance(
    deltaSeconds,
    scratchRotation,
    stream,
    Math.max(field.tipReachMeters, field.secondReachMeters),
  );
};

/**
 * Follow the aircraft and the camera, just before the mesh is drawn.
 * @param vapor Whose it is
 * @param renderer The renderer drawing it
 * @param scene The scene it is drawn in, for its fog
 * @param camera The camera it is drawn from
 * @hot
 * @internal
 */
export const follow = (
  vapor: WingVapor,
  renderer: { info: { frame: number } },
  scene: Object3D,
  camera: Camera,
) => {
  const { uniforms, mesh } = vapor;

  placeRigid(vapor.mesh, vapor.object, vapor._frame);
  scratchInverse.copy(mesh.matrixWorld).invert();
  uniforms.camera.value
    .setFromMatrixPosition(camera.matrixWorld)
    .applyMatrix4(scratchInverse);
  uniforms.sunDirection.value
    .fromArray(vapor._look.sunDirection)
    .transformDirection(scratchInverse);
  budget(vapor, camera);
  writeSceneFog(uniforms.fog, scene);

  // The clock, once a frame however many cameras draw it
  if (renderer.info.frame !== vapor._frameNumber) {
    vapor._frameNumber = renderer.info.frame;
    readFlight(vapor);
    stepClock(vapor);
    vapor._state = refresh(vapor);
    vapor._notify();
  }

  writeVaporBounds(uniforms, vapor._tubes);
};
