import {
  glareLaid,
  glarePsf,
  glareRadius,
  hideGlare,
  layGlare,
  SightLine,
  type GlareLight,
} from "@aeronautic/core";
import { Vector3, type Object3D, type PerspectiveCamera } from "three";
import type { Gunfire } from "../Gunfire";
import { layEnd, layLight, linesLaid } from "../lines";
import type { FiringMuzzle, Tracer } from "../shots";
import { step, type Renderer } from "../step";
import { tracerPath } from "../tracer";

/** The faintest luminance worth drawing, on the display: 10 bits' step */
const FAINTEST = 1 / 1024;

const DEGREES = 180 / Math.PI;

/** How much of a flash is its ball at the muzzle, the rest its tongue */
const BALL_SHARE = 0.4;

const sight = new SightLine();
const near = new Vector3();
const far = new Vector3();
const color: [number, number, number] = [0, 0, 0];

/** The glare being laid: one at a time, so none allocates */
const glare: GlareLight = {
  view: sight.view,
  rgb: color,
  core: 0,
  coreLuminance: 0,
  radius: 0,
  bias: 0,
};

/** What is laid so far, for this camera */
const laid = { lines: 0, glares: 0, floor: FAINTEST };

/**
 * Lay one light: a line of it, and its glare from the line's middle.
 * @param gunfire Whose it is
 * @param rgb Its colour
 * @param candelas How bright it is
 * @param sigma How wide, metres
 * @hot
 */
const layLine = (
  gunfire: Gunfire,
  rgb: readonly [number, number, number],
  candelas: number,
  sigma: number,
) => {
  const { geometry } = gunfire.light;
  const index = laid.lines++;

  sight.to(near.add(gunfire._origin), gunfire._extinction);
  layEnd(
    geometry,
    index * 2,
    sight.view,
    Math.max(sigma, sight.pixelRadians * sight.distanceMeters),
  );

  sight.to(far.add(gunfire._origin), gunfire._extinction);
  layEnd(
    geometry,
    index * 2 + 1,
    sight.view,
    Math.max(sigma, sight.pixelRadians * sight.distanceMeters),
  );

  sight.to(near.add(far).multiplyScalar(0.5), gunfire._extinction);

  for (let channel = 0; channel < 3; channel++) {
    color[channel] = rgb[channel] * sight.transmission[channel] * sight.kept;
  }

  layLight(
    geometry,
    index,
    color,
    candelas * gunfire._values.exposure * (1 - gunfire._scattered),
  );
};

/**
 * Lay the glare of the light just laid, round its middle. The line itself is
 * the light's own disc, so the glare's middle is only the eye's veil.
 * @hot
 */
const layVeil = (
  gunfire: Gunfire,
  camera: PerspectiveCamera,
  rgb: readonly [number, number, number],
  candelas: number,
) => {
  const { geometry } = gunfire.glare;
  const values = gunfire._values;
  const index = laid.glares++;
  const brightest = sight.illuminance(rgb, candelas * values.exposure, color);

  if (!(brightest > 0)) {
    hideGlare(geometry, index);

    return;
  }

  const disc = Math.max(0.1, sight.pixelRadians * DEGREES);

  glare.core = disc / DEGREES;
  glare.coreLuminance = glarePsf(disc, values);
  glare.radius =
    Math.max(glareRadius(brightest, laid.floor, values), disc) / DEGREES;
  glare.bias = 0.5 + 2 * sight.pixelRadians * sight.distanceMeters;
  layGlare(geometry, index, camera, glare);
};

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
  const open = Math.min(values.shutterSeconds, age);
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
    values.tracerCandelas * (open / Math.max(values.shutterSeconds, 1e-6));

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
  laid.lines = 0;
  laid.glares = 0;
  laid.floor = FAINTEST / Math.max(renderer.toneMappingExposure ?? 1, 1e-12);

  if (camera.isPerspectiveCamera) {
    const { _tracers: tracers, _guns: guns } = gunfire;

    sight.from(renderer, scene, camera);

    for (let index = 0; index < tracers.count; index++) {
      drawTracer(gunfire, camera, tracers.items[index]);
    }

    for (const gun of guns) {
      if (gun.flashShare > 0) drawFlash(gunfire, camera, gun);
    }
  }

  linesLaid(gunfire.light.geometry, laid.lines);
  glareLaid(gunfire.glare.geometry, laid.glares);
};
