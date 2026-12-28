import {
  glareLaid,
  glarePsf,
  glareRadius,
  hideGlare,
  layGlare,
  SightLine,
  type Extinction,
  type GlareLight,
  type Observer,
} from "@aeronautic/core";
import { Vector3, type Object3D, type PerspectiveCamera } from "three";
import type { GunMesh, LineMesh } from "../gunMeshes";
import { layEnd, layLight, linesLaid } from "../lines";
import type { Renderer } from "../step";

// What the guns' lights and the impacts' are laid with

/**
 * An effect whose lights are laid here.
 * @internal
 */
export type LightSource = {
  readonly light: LineMesh;
  readonly glare: GunMesh;

  /** Where its group is in the world */
  readonly _origin: Vector3;
  readonly _extinction: Extinction;

  /** The share of each light the eye scatters into its glare */
  readonly _scattered: number;
  readonly _values: Required<Observer> & { exposure: number };
};

/** The faintest luminance worth drawing, on the display: 10 bits' step */
const FAINTEST = 1 / 1024;

const DEGREES = 180 / Math.PI;

const sight = new SightLine();

/** One end of the line to lay, from the group's origin, world axes. @internal */
export const near = new Vector3();

/** Its other end. @internal */
export const far = new Vector3();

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
 * Start laying an effect's lights for a camera.
 * @param renderer The renderer
 * @param scene The scene, for its fog
 * @param camera The camera
 * @hot
 * @internal
 */
export const beginLight = (
  renderer: Renderer,
  scene: Object3D,
  camera: PerspectiveCamera,
) => {
  laid.lines = 0;
  laid.glares = 0;
  laid.floor = FAINTEST / Math.max(renderer.toneMappingExposure ?? 1, 1e-12);
  sight.from(renderer, scene, camera);
};

/**
 * Draw what was laid, and nothing else.
 * @param source Whose it is
 * @hot
 * @internal
 */
export const endLight = (source: LightSource) => {
  linesLaid(source.light.geometry, laid.lines);
  glareLaid(source.glare.geometry, laid.glares);
};

/**
 * Lay one light: a line of it from `near` to `far`.
 * @param source Whose it is
 * @param rgb Its colour
 * @param candelas How bright it is
 * @param sigma How wide, metres
 * @hot
 * @internal
 */
export const layLine = (
  source: LightSource,
  rgb: readonly [number, number, number],
  candelas: number,
  sigma: number,
) => {
  const { geometry } = source.light;
  const index = laid.lines++;

  sight.to(near.add(source._origin), source._extinction);
  layEnd(
    geometry,
    index * 2,
    sight.view,
    Math.max(sigma, sight.pixelRadians * sight.distanceMeters),
  );

  sight.to(far.add(source._origin), source._extinction);
  layEnd(
    geometry,
    index * 2 + 1,
    sight.view,
    Math.max(sigma, sight.pixelRadians * sight.distanceMeters),
  );

  sight.to(near.add(far).multiplyScalar(0.5), source._extinction);

  for (let channel = 0; channel < 3; channel++) {
    color[channel] = rgb[channel] * sight.transmission[channel] * sight.kept;
  }

  layLight(
    geometry,
    index,
    color,
    candelas * source._values.exposure * (1 - source._scattered),
  );
};

/**
 * Lay the glare of the light just laid, round its middle. The line itself is
 * the light's own disc, so the glare's middle is only the eye's veil.
 * @param source Whose it is
 * @param camera The camera
 * @param rgb Its colour
 * @param candelas How bright it is
 * @hot
 * @internal
 */
export const layVeil = (
  source: LightSource,
  camera: PerspectiveCamera,
  rgb: readonly [number, number, number],
  candelas: number,
) => {
  const { geometry } = source.glare;
  const values = source._values;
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
