import {
  Vector2,
  Vector3,
  type BufferGeometry,
  type Float32BufferAttribute,
  type PerspectiveCamera,
} from "three";
import { GLARE_ATTRIBUTES } from "./glareMaterial";
import { isHeadset } from "./headset";

const scratchSize = new Vector2();
const direction = new Vector3();
const upward = new Vector3();
const sideways = new Vector3();
const scratchPoint = new Vector3();

/** How many points round its rim a light's reach on the screen is found at */
const RIM_POINTS = 24;

/** Past this off the view's axis a cone's rim cannot be projected, radians */
const WIDEST_RADIANS = (85 * Math.PI) / 180;

/**
 * How far off the first eye's picture a headset's other eye sees, NDC: its
 * view reaches further out to its own side
 */
const HEADSET_EDGE = 2;

/** The rectangle on the screen a quad covers, NDC */
const quad = { left: -1, right: 1, bottom: -1, top: 1 };

/** Where the light is on the screen, uv, or -1 off it */
const middle = { across: -1, down: -1 };

/** Which side of the quad each of its two triangles' corners is on */
const CORNERS = [
  { isRight: false, isTop: false },
  { isRight: true, isTop: false },
  { isRight: true, isTop: true },
  { isRight: false, isTop: false },
  { isRight: true, isTop: true },
  { isRight: false, isTop: true },
] as const;

/**
 * A pixel's angular radius at the middle of a camera's view: no light's own
 * disc is drawn smaller.
 * @param renderer The renderer, for its drawing buffer's size
 * @param camera The camera
 * @returns Radians
 * @example
 * ```tsx
 * import { glarePixel } from "@aeronautic/core";
 * import type { WebGPURenderer } from "three/webgpu";
 * import { PerspectiveCamera } from "three";
 *
 * declare const renderer: WebGPURenderer;
 *
 * const camera = new PerspectiveCamera(50, 16 / 9);
 *
 * console.log(glarePixel(renderer, camera), "radians a pixel");
 * ```
 */
export const glarePixel = (
  renderer: { getDrawingBufferSize: (target: Vector2) => Vector2 },
  camera: PerspectiveCamera,
): number => {
  renderer.getDrawingBufferSize(scratchSize);

  return Math.atan(
    1 / camera.projectionMatrix.elements[5] / Math.max(scratchSize.y, 1),
  );
};

/**
 * One light's glare, as `layGlare` draws it.
 */
export type GlareLight = {
  /** Where the light is, in the camera's view space */
  view: Vector3;

  /** Its illuminance at the eye, red, green and blue, in the scene's units */
  rgb: readonly [number, number, number];

  /** The angular radius of its own disc, radians */
  core: number;

  /** The disc's luminance per lux at the eye */
  coreLuminance: number;

  /** How far round it its veil is worth drawing, radians */
  radius: number;

  /** How far in front of it the scene may be and leave it seen, metres */
  bias: number;
};

/**
 * Two directions square to the light's, round which the cone's rim is laid.
 * @hot
 */
const squareUp = () => {
  upward.set(0, 1, 0).addScaledVector(direction, -direction.y);

  if (upward.lengthSq() < 1e-8) upward.set(1, 0, 0);

  upward.normalize();
  sideways.crossVectors(direction, upward);
};

/**
 * Find the rectangle round the cone the veil fills. The rim bulges between
 * its points, by up to 1/cos(π/24).
 * @hot
 */
const boundCone = (camera: PerspectiveCamera, radius: number, edge: number) => {
  const cosine = Math.cos(radius);
  const sine = Math.sin(radius);

  quad.left = Infinity;
  quad.right = -Infinity;
  quad.bottom = Infinity;
  quad.top = -Infinity;
  squareUp();

  for (let index = 0; index < RIM_POINTS; index++) {
    const angle = (index / RIM_POINTS) * Math.PI * 2;

    scratchPoint
      .copy(direction)
      .multiplyScalar(cosine)
      .addScaledVector(upward, Math.cos(angle) * sine)
      .addScaledVector(sideways, Math.sin(angle) * sine)
      .applyMatrix4(camera.projectionMatrix);
    quad.left = Math.min(quad.left, scratchPoint.x);
    quad.right = Math.max(quad.right, scratchPoint.x);
    quad.bottom = Math.min(quad.bottom, scratchPoint.y);
    quad.top = Math.max(quad.top, scratchPoint.y);
  }

  const padX = (quad.right - quad.left) * 0.01;
  const padY = (quad.top - quad.bottom) * 0.01;

  quad.left = Math.max(quad.left - padX, -edge);
  quad.right = Math.min(quad.right + padX, edge);
  quad.bottom = Math.max(quad.bottom - padY, -edge);
  quad.top = Math.min(quad.top + padY, edge);
};

/**
 * Find where on the screen, and how far round, a light's veil reaches.
 * @returns Whether any of it is on the screen
 * @hot
 */
const placeQuad = (camera: PerspectiveCamera, radius: number): boolean => {
  const offAxis = Math.acos(Math.min(Math.max(-direction.z, -1), 1));

  const edge = isHeadset(camera) ? HEADSET_EDGE : 1;

  quad.left = -edge;
  quad.right = edge;
  quad.bottom = -edge;
  quad.top = edge;

  if (offAxis + radius < WIDEST_RADIANS) boundCone(camera, radius, edge);

  return quad.right > quad.left && quad.top > quad.bottom;
};

/**
 * Find where the light itself is on the screen, to read the depth there.
 * @hot
 */
const placeMiddle = (camera: PerspectiveCamera, view: Vector3) => {
  middle.across = -1;
  middle.down = -1;

  if (view.z >= 0) return;

  scratchPoint.copy(view).applyMatrix4(camera.projectionMatrix);

  if (Math.abs(scratchPoint.x) > 1 || Math.abs(scratchPoint.y) > 1) return;

  middle.across = (scratchPoint.x + 1) / 2;
  middle.down = (1 - scratchPoint.y) / 2;
};

/**
 * Write a corner, and the view ray through it: a point on one depth plane, so
 * it interpolates linearly across the screen.
 * @hot
 */
const writeCorner = (
  geometry: BufferGeometry,
  vertex: number,
  corner: (typeof CORNERS)[number],
  camera: PerspectiveCamera,
) => {
  const x = corner.isRight ? quad.right : quad.left;
  const y = corner.isTop ? quad.top : quad.bottom;

  geometry.getAttribute("position").setXYZ(vertex, x, y, 0);
  scratchPoint.set(x, y, 0.5).applyMatrix4(camera.projectionMatrixInverse);
  geometry
    .getAttribute("ray")
    .setXYZ(vertex, scratchPoint.x, scratchPoint.y, scratchPoint.z);
};

/** @hot */
const writeLight = (
  geometry: BufferGeometry,
  vertex: number,
  light: GlareLight,
) => {
  const { rgb } = light;

  geometry
    .getAttribute("light")
    .setXYZW(vertex, direction.x, direction.y, direction.z, light.view.z);
  geometry
    .getAttribute("glow")
    .setXYZW(vertex, rgb[0], rgb[1], rgb[2], light.core);
  geometry
    .getAttribute("centre")
    .setXYZW(
      vertex,
      middle.across,
      middle.down,
      light.coreLuminance,
      light.bias,
    );
};

/**
 * Leave a light's quad undrawn.
 * @param geometry The glare's geometry
 * @param index Which quad
 * @hot
 * @example
 * ```tsx
 * import { createGlareGeometry, hideGlare, glareLaid } from "@aeronautic/core";
 *
 * const geometry = createGlareGeometry(2);
 *
 * hideGlare(geometry, 0);
 * hideGlare(geometry, 1);
 * glareLaid(geometry, 2);
 * ```
 */
export const hideGlare = (geometry: BufferGeometry, index: number) => {
  geometry.getAttribute("position").array.fill(0, index * 18, (index + 1) * 18);
};

/**
 * Lay one light's glare quad on the screen, as far round it as its veil
 * reaches, or nothing if it is off the screen.
 * @param geometry The glare's geometry, from `createGlareGeometry`
 * @param index Which quad
 * @param camera The camera it is seen from
 * @param light The light
 * @hot
 * @example
 * ```tsx
 * import { type GlareLight, createGlareGeometry, layGlare, glareLaid } from "@aeronautic/core";
 * import { PerspectiveCamera } from "three";
 *
 * declare const light: GlareLight;
 *
 * const geometry = createGlareGeometry(1);
 *
 * layGlare(geometry, 0, new PerspectiveCamera(), light);
 * glareLaid(geometry, 1);
 * ```
 */
export const layGlare = (
  geometry: BufferGeometry,
  index: number,
  camera: PerspectiveCamera,
  light: GlareLight,
) => {
  direction.copy(light.view).normalize();

  if (!placeQuad(camera, light.radius)) {
    hideGlare(geometry, index);

    return;
  }

  placeMiddle(camera, light.view);

  for (let corner = 0; corner < CORNERS.length; corner++) {
    const vertex = index * CORNERS.length + corner;

    writeCorner(geometry, vertex, CORNERS[corner], camera);
    writeLight(geometry, vertex, light);
  }
};

/**
 * Send the laid quads to the GPU, and draw so many of them.
 * @param geometry The glare's geometry
 * @param count How many quads
 * @example
 * ```tsx
 * import { type GlareLight, createGlareGeometry, layGlare, glareLaid } from "@aeronautic/core";
 * import { PerspectiveCamera } from "three";
 *
 * declare const light: GlareLight;
 *
 * const geometry = createGlareGeometry(1);
 *
 * layGlare(geometry, 0, new PerspectiveCamera(), light);
 * glareLaid(geometry, 1);
 * ```
 */
export const glareLaid = (geometry: BufferGeometry, count: number) => {
  for (const [name, size] of Object.entries(GLARE_ATTRIBUTES)) {
    const attribute = geometry.getAttribute(name) as Float32BufferAttribute;

    attribute.clearUpdateRanges();
    attribute.addUpdateRange(0, count * 6 * size);
    attribute.needsUpdate = true;
  }

  geometry.setDrawRange(0, count * 6);
};
