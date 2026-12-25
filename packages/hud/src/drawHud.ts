import { chromaticityRgb, devWarn } from "@aeronautic/core";
import {
  type BufferGeometry,
  type InstancedBufferAttribute,
  type InstancedBufferGeometry,
  Matrix4,
  type PerspectiveCamera,
  Vector2,
  Vector3,
} from "three";
import type { Hud } from "./Hud";
import type { HudSituation } from "./HudSituation";
import type { SymbolEntry } from "./shownSymbols";
import type { HudSymbol } from "./symbols/symbolTypes";

// The HUD's frame: its symbols written once, then seen from each camera
// See docs/design/hud.md

/**
 * What is read of the renderer.
 * @internal
 */
export type Renderer = {
  info: { frame: number };
  getDrawingBufferSize: (target: Vector2) => Vector2;
  getRenderTarget?: () => { height: number } | null;
};

/** A Gaussian's width where half as bright, over its standard deviation */
const WIDTH_PER_DEVIATION = 2 * Math.sqrt(2 * Math.LN2);

/** A stroke is no thinner than this many pixels: a screen is coarser than an eye */
const LEAST_PIXELS = 1.5;

const world = new Matrix4();
const right = new Vector3();
const up = new Vector3();
const aft = new Vector3();
const seat = new Vector3();
const size = new Vector2();

/**
 * Where the pilot's eye is in the world, and the aircraft's axes: right, up
 * and aft, of unit length whatever the model is scaled by.
 * @hot
 */
const placeWorld = (hud: Hud) => {
  world.multiplyMatrices(hud.group.matrixWorld, hud._frame);
  world.extractBasis(right, up, aft);
  seat.setFromMatrixPosition(world);
  world.makeBasis(right.normalize(), up.normalize(), aft.normalize());
  world.setPosition(seat);
};

/** Its colour again, worked out only when it has changed. */
const readColor = (entry: SymbolEntry) => {
  const { chromaticity } = entry.symbol;

  entry.chromaticity = chromaticity;
  entry.rgb = chromaticity && chromaticityRgb(chromaticity);
};

/** @hot */
const isVisible = ({ visible }: HudSymbol, situation: HudSituation) =>
  typeof visible === "function" ? visible(situation) : visible !== false;

/**
 * Send the strokes written, and no more, to the GPU.
 * @hot
 */
const send = (geometry: BufferGeometry, name: string, strokes: number) => {
  const attribute = geometry.getAttribute(name) as InstancedBufferAttribute;

  attribute.clearUpdateRanges();
  attribute.addUpdateRange(0, strokes * 4);
  attribute.needsUpdate = true;
};

/** @hot */
const writeStrokes = (hud: Hud) => {
  const { _pen: pen, _situation: situation, mesh } = hud;

  if (hud.flight === null) {
    devWarn(
      "hud:flight",
      "The HUD has no flight to read, so only its attitude is right. Put <Hud> inside a <FlightProvider>, or give it a flight.",
    );
  }

  situation.flight = (hud.flight ?? hud._still).values;
  situation.settings = hud._resolved;
  situation._update(world);
  pen._count = 0;

  for (const entry of hud._shown) {
    const { symbol } = entry;

    if (!isVisible(symbol, situation)) continue;
    if (symbol.chromaticity !== entry.chromaticity) readColor(entry);

    pen._begin(
      symbol,
      entry.rgb ?? hud._rgb,
      hud._resolved.characterHeightRadians,
    );
    symbol.draw(pen, situation);
  }

  send(mesh.geometry, "stroke", pen._count);
  send(mesh.geometry, "ink", pen._count);
  hud._readPeak();
};

/**
 * Half a pixel's height, for the size of what is being drawn to.
 * @hot
 */
const pixelRadians = (renderer: Renderer, camera: PerspectiveCamera) => {
  const height =
    renderer.getRenderTarget?.()?.height ??
    renderer.getDrawingBufferSize(size).y;

  return 2 / (camera.projectionMatrix.elements[5] * Math.max(height, 1));
};

/** @hot */
const seeFrom = (hud: Hud, renderer: Renderer, camera: PerspectiveCamera) => {
  const { _uniforms: uniforms, _resolved: settings } = hud;
  const eye = uniforms.eye.value;

  // On the CPU, in doubles: the glass is a hand's width from the eye, and the
  // aircraft may be kilometres from the origin
  eye.setFromMatrixPosition(camera.matrixWorld).sub(seat);
  eye.set(eye.dot(right), eye.dot(up), eye.dot(aft));
  world.premultiply(camera.matrixWorldInverse);
  uniforms.toView.value.setFromMatrix4(world);

  uniforms.spread.value
    .set(
      settings.lineWidthRadians,
      pixelRadians(renderer, camera) * LEAST_PIXELS,
    )
    .divideScalar(WIDTH_PER_DEVIATION);

  // From past the glass there is nothing to see: the light goes to the pilot
  const ahead =
    uniforms.glassNormal.value.dot(eye) -
    uniforms.glassNormal.value.dot(uniforms.glass.value);

  (hud.mesh.geometry as InstancedBufferGeometry).instanceCount =
    ahead > 0 ? hud._pen._count : 0;
};

/**
 * Draw a HUD for a camera, just before its mesh is.
 * @param hud The HUD
 * @param renderer The renderer
 * @param camera The camera
 * @hot
 * @internal
 */
export const drawHud = (
  hud: Hud,
  renderer: Renderer,
  camera: PerspectiveCamera,
) => {
  placeWorld(hud);

  if (renderer.info.frame !== hud._frameNumber) {
    hud._frameNumber = renderer.info.frame;
    writeStrokes(hud);
  }

  seeFrom(hud, renderer, camera);
};

/**
 * What the settings come to in the shader: worked out when they change.
 * @param hud The HUD
 * @internal
 */
export const writeSettings = (hud: Hud) => {
  const { _uniforms: uniforms, _resolved: settings } = hud;
  const tilt = settings.glassTiltRadians;
  const elevation = settings.fieldElevationRadians;
  const half = settings.verticalFieldOfViewRadians / 2;
  const side = Math.tan(settings.horizontalFieldOfViewRadians / 2);

  uniforms.glassNormal.value.set(0, -Math.sin(tilt), Math.cos(tilt));
  uniforms.glassUp.value.set(0, Math.cos(tilt), Math.sin(tilt));
  uniforms.glassHalf.value.set(
    settings.glassWidthMeters / 2,
    settings.glassHeightMeters / 2,
  );
  uniforms.glass.value
    .set(0, Math.sin(elevation), -Math.cos(elevation))
    .multiplyScalar(settings.glassDistanceMeters);
  uniforms.field.value.set(
    -side,
    Math.tan(elevation - half),
    side,
    Math.tan(elevation + half),
  );
  uniforms.corners.value.set(
    Math.min(
      settings.glassCornerMeters,
      settings.glassWidthMeters / 2,
      settings.glassHeightMeters / 2,
    ),
    Math.min(
      Math.tan(settings.fieldCornerRadians),
      side,
      (uniforms.field.value.w - uniforms.field.value.y) / 2,
    ),
  );
  uniforms.light.value =
    settings.luminanceCandelasPerSquareMeter * settings.exposure;
  hud._rgb = chromaticityRgb(settings.chromaticity);
};
