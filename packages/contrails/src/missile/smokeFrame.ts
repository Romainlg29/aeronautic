import {
  placeRigid,
  SeenMiddle,
  writeSceneFog,
  type Flight,
} from "@aeronautic/core";
import { Matrix3, Matrix4, Vector3, type Camera, type Object3D } from "three";
import { puffLayers, puffTexel } from "../puffGeometry";
import { layMotor } from "./laySmoke";
import type { MissileSmoke } from "./MissileSmoke";
import type { MotorTrail } from "./MotorTrail";

/** A frame longer than this is a tab coming back: the game stood still too */
const MAX_FRAME_SECONDS = 0.25;

/**
 * A flight's altitude is read to the nearest this many metres, so a climb does
 * not work the smoke out again every frame
 */
const FLIGHT_ALTITUDE_STEP_METERS = 50;

const identity = new Matrix4();
const airInverse = new Matrix4();
const position = new Vector3();
const wind = new Vector3();
const toAir = new Matrix3();
const middle = new SeenMiddle();

/** Enough of the puffs to tell where the trails are */
const LOOKED_AT = 64;

/** @hot */
const readFlight = (smoke: MissileSmoke, flight: Flight) => {
  if (flight.version === smoke._readVersion && flight === smoke._readFrom) {
    return;
  }

  const { _air: air } = smoke;
  const { altitudeMeters, temperatureOffsetKelvin, relativeHumidity } =
    flight.values;
  const altitude =
    Math.round(altitudeMeters / FLIGHT_ALTITUDE_STEP_METERS) *
    FLIGHT_ALTITUDE_STEP_METERS;

  smoke._readFrom = flight;
  smoke._readVersion = flight.version;

  if (
    air.altitudeMeters === altitude &&
    air.temperatureOffsetKelvin === temperatureOffsetKelvin &&
    air.relativeHumidity === relativeHumidity
  ) {
    return;
  }

  air.altitudeMeters = altitude;
  air.temperatureOffsetKelvin = temperatureOffsetKelvin;
  air.relativeHumidity = relativeHumidity;
  smoke._workOut();
};

/**
 * Follow a burning motor to where it is now, and put it out when it has burnt
 * what it holds.
 * @hot
 */
const burnOn = (smoke: MissileSmoke, trail: MotorTrail) => {
  const now = smoke._timer.timeSeconds;

  if (Number.isNaN(trail._litSeconds)) trail._litSeconds = now;

  trail.nozzle.updateWorldMatrix(true, false);
  position
    .setFromMatrixPosition(trail.nozzle.matrixWorld)
    .applyMatrix4(airInverse)
    .sub(smoke._drift);
  trail._path.record(
    now,
    position,
    trail._kilogramsPerSecond,
    trail._motor.thrustNewtons,
  );

  const outSeconds = trail._litSeconds + Math.max(trail._motor.burnSeconds, 0);

  if (now >= outSeconds) trail._outSeconds = outSeconds;
};

/** Let go of the trails whose youngest smoke is gone. @hot */
const dropOld = (smoke: MissileSmoke) => {
  const { _trails: trails } = smoke;
  let kept = 0;

  for (const trail of trails) {
    const isGone =
      !trail.burning &&
      (trail._path.count < 2 ||
        smoke._timer.timeSeconds - trail._outSeconds >= smoke._smokeSeconds);

    if (!isGone) trails[kept++] = trail;
  }

  trails.length = kept;
};

/** @hot */
const stepClock = (smoke: MissileSmoke) => {
  const seconds = smoke._timer.step(
    Math.max(smoke.timeScale, 0),
    MAX_FRAME_SECONDS,
  );

  // The path is kept in the air's own frame, which the wind carries off
  smoke._drift.addScaledVector(
    wind.fromArray(smoke._windMetersPerSecond).applyMatrix3(toAir),
    seconds,
  );

  for (const trail of smoke._trails) {
    if (trail._isStale) trail._refresh(smoke._day);
    if (trail.burning) burnOn(smoke, trail);
  }

  dropOld(smoke);
  smoke._count();
};

/** @hot */
const layAll = (smoke: MissileSmoke) => {
  const { _puffs: texture, mesh } = smoke;
  let laid = 0;

  for (const trail of smoke._trails) laid = layMotor(smoke, trail, laid);

  // With no smoke one empty puff is drawn, as WebGPU warns of a draw of nothing
  if (laid === 0) (texture.image.data as Float32Array).fill(0, 0, 4);

  mesh.geometry.setDrawRange(0, Math.max(laid, 1) * 6);

  const layers = laid > 0 || smoke._hasLaid ? puffLayers(laid) : 0;

  smoke._hasLaid = laid > 0;

  if (layers === 0) return;

  // Only the layers with puffs in them: what is past them is never drawn
  for (let layer = 0; layer < layers; layer++) {
    texture.addLayerUpdate(layer);
  }

  texture.needsUpdate = true;
};

/**
 * Sort the smoke from the middle of what the camera sees of it, so it falls
 * among the other effects as it stands.
 * @hot
 */
const sortSmoke = (smoke: MissileSmoke, camera: Camera) => {
  const { mesh, _puffs: texture } = smoke;

  if (!smoke._hasLaid) return;

  const data = texture.image.data as Float32Array;
  const laid = mesh.geometry.drawRange.count / 6;
  const step = Math.max(Math.floor(laid / LOOKED_AT), 1);

  middle.begin();

  for (let puff = 0; puff < laid; puff += step) {
    position
      .fromArray(data, puffTexel(puff, 2, 1))
      .applyMatrix4(mesh.matrixWorld)
      .applyMatrix4(camera.matrixWorldInverse);

    // What is behind the camera hides nothing
    if (position.z <= 0) {
      middle.add(position.x, position.y, position.z, 1);
    }
  }

  middle.sort(mesh, camera.matrixWorld);
};

/**
 * Follow the missiles and the camera, just before the mesh is drawn.
 * @param smoke Whose it is
 * @param renderer The renderer drawing it
 * @param scene The scene it is drawn in, for its fog
 * @param camera The camera it is drawn from
 * @hot
 * @internal
 */
export const followMissiles = (
  smoke: MissileSmoke,
  renderer: { info: { frame: number } },
  scene: Object3D,
  camera: Camera,
) => {
  const { uniforms, mesh, _origin: origin } = smoke;
  const { frame } = renderer.info;

  placeRigid(mesh, smoke.object, identity);
  airInverse.copy(mesh.matrixWorld).invert();
  uniforms.camera.value
    .setFromMatrixPosition(camera.matrixWorld)
    .applyMatrix4(airInverse);

  // Once a frame, however many cameras draw it: laid from the first one's
  // place, so a world's coordinates never meet the GPU's short floats
  if (frame !== smoke._frameNumber) {
    smoke._frameNumber = frame;
    origin.copy(uniforms.camera.value);

    toAir.setFromMatrix4(airInverse);

    if (smoke.flight) readFlight(smoke, smoke.flight);

    stepClock(smoke);
    layAll(smoke);
  }

  mesh.matrixWorld.multiply(
    airInverse.makeTranslation(origin.x, origin.y, origin.z),
  );
  sortSmoke(smoke, camera);
  uniforms.camera.value.sub(origin);
  uniforms.sunDirection.value
    .fromArray(smoke._look.sunDirection)
    .transformDirection(airInverse.copy(mesh.matrixWorld).invert());
  writeSceneFog(uniforms.fog, scene);
};
