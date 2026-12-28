import type { Object3D, PerspectiveCamera } from "three";
import type { Gunfire } from "../Gunfire";
import type { FiringMuzzle, Tracer } from "../shots";
import { step, type Renderer } from "../step";
import { tracerPath } from "../tracer";
import {
  beginLight,
  endLight,
  far,
  layLine,
  layVeil,
  near,
} from "./lightLines";

/** How much of a flash is its ball at the muzzle, the rest its tongue */
const BALL_SHARE = 0.4;

/**
 * A tracer, streaked over where it went past the aircraft while the shutter
 * was open.
 * @hot
 */
const drawTracer = (
  gunfire: Gunfire,
  camera: PerspectiveCamera,
  tracer: Tracer,
) => {
  const values = gunfire._values;
  const age = gunfire._timer.timeSeconds - tracer.bornSeconds;
  const shutter = values.shutterSeconds * gunfire._filmRate;
  const open = Math.min(shutter, age);
  const half = values.tracerHalfSpeedSeconds;

  tracerPath(tracer.velocity, half, age, far)
    .add(tracer.from)
    .add(gunfire._drift);
  tracerPath(tracer.velocity, half, age - open, near)
    .add(tracer.from)
    .add(gunfire._drift)
    .addScaledVector(gunfire._velocity, open);

  // One that has just left has lit only some of the exposure
  const candelas =
    values.tracerCandelas * Math.min(open / Math.max(shutter, 1e-9), 1);

  layLine(gunfire, gunfire._tracerColor, candelas, values.tracerRadiusMeters);
  layVeil(gunfire, camera, gunfire._tracerColor, candelas);
};

/**
 * A muzzle's flash: a ball at the muzzle, and a tongue ahead of it.
 * @hot
 */
const drawFlash = (
  gunfire: Gunfire,
  camera: PerspectiveCamera,
  gun: FiringMuzzle,
) => {
  const values = gunfire._values;
  const candelas = values.flashCandelas * gun.flashShare;
  const width = values.flashRadiusMeters;

  // No two alike: the golden ratio's steps spread evenly, with no pattern
  const reach =
    values.flashLengthMeters * (0.7 + 0.6 * ((gun.fired * 0.618034) % 1));

  near.copy(gun.position);
  far.copy(gun.position).addScaledVector(gun.aim, reach);
  layLine(
    gunfire,
    gunfire._flashColor,
    candelas * (1 - BALL_SHARE),
    width * 0.6,
  );

  near.copy(gun.position);
  far.copy(gun.position).addScaledVector(gun.aim, width);
  layLine(gunfire, gunfire._flashColor, candelas * BALL_SHARE, width);
  layVeil(gunfire, camera, gunfire._flashColor, candelas);
};

/**
 * Lay the tracers, the flashes and their glare for this camera, just before
 * they are drawn.
 * @param gunfire Whose they are
 * @param renderer The renderer
 * @param scene The scene, for its fog
 * @param camera The camera
 * @hot
 * @internal
 */
export const drawLight = (
  gunfire: Gunfire,
  renderer: Renderer,
  scene: Object3D,
  camera: PerspectiveCamera,
) => {
  step(gunfire, renderer);
  beginLight(renderer, scene, camera);

  if (camera.isPerspectiveCamera) {
    const { _tracers: tracers, _guns: guns } = gunfire;

    for (let index = 0; index < tracers.count; index++) {
      drawTracer(gunfire, camera, tracers.items[index]);
    }

    for (const gun of guns) {
      if (gun.flashShare > 0) drawFlash(gunfire, camera, gun);
    }
  }

  endLight(gunfire);
};
