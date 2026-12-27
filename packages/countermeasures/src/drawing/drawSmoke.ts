import type { Object3D, PerspectiveCamera } from "three";
import type { Countermeasures } from "../Countermeasures";
import { smokeLine, smokePoint } from "../airborne";
import type { Burning, Renderer, Smoke } from "../countermeasuresState";
import { tick } from "../flightStep";
import {
  attributeArray,
  drawLaid,
  drawNothing,
  laySection,
  startRibbon,
} from "../ribbon";
import { sortMeshes } from "./sortMeshes";
import {
  scratchCamera,
  scratchDirection,
  scratchLeft,
  scratchMatrix,
  scratchNext,
  scratchOrigin,
  scratchPoint,
  scratchRight,
  scratchSide,
  scratchSun,
  scratchToward,
  scratchWorld,
  sectionRgb,
  sight,
} from "../scratch";
import {
  SMOKE_SIGMAS,
  SMOKE_VERTICES,
  henyeyGreenstein,
  smokeSigma,
} from "../smoke";

/** The section being laid: one at a time, so no point allocates */
const section = {
  /** Whether it is at the burning flare itself */
  isHead: false,

  /** How long the trail is there, to the next point */
  segmentMeters: 0,
  sigmaMeters: 0,

  /** Its σ as drawn: two pixels wide at least */
  drawnMeters: 0,

  /** Its depth through its middle, to the eye */
  tau: 0,
};

/**
 * Where a point of a trail is, which way the trail runs there, and which way
 * the camera is.
 * @param countermeasures Whose it is
 * @param trail The trail
 * @param index Which point
 * @param last The trail's last point
 * @hot
 */
const placeSection = (
  countermeasures: Countermeasures,
  trail: Smoke,
  index: number,
  last: number,
) => {
  const at = smokePoint(countermeasures, trail, index, scratchPoint);

  // On to the next point, or on from the last
  if (index < last) {
    smokePoint(countermeasures, trail, index + 1, scratchNext);
    scratchDirection.subVectors(scratchNext, at);
  } else {
    smokePoint(countermeasures, trail, index - 1, scratchNext);
    scratchDirection.subVectors(at, scratchNext);
  }

  section.segmentMeters = scratchDirection.length();

  if (section.segmentMeters > 1e-6) {
    scratchDirection.multiplyScalar(1 / section.segmentMeters);
  } else {
    scratchDirection.set(0, 1, 0);
  }

  sight.to(
    scratchWorld.copy(at).add(scratchOrigin),
    countermeasures._extinction,
  );
  scratchToward
    .subVectors(scratchCamera, at)
    .multiplyScalar(1 / sight.distanceMeters);
};

/**
 * How wide a point's smoke is by now, and how deep.
 * @param countermeasures Whose it is
 * @param trail The trail
 * @param index Which point
 * @hot
 */
const measureSection = (
  countermeasures: Countermeasures,
  trail: Smoke,
  index: number,
) => {
  const lit = countermeasures._lit;
  const line = section.isHead
    ? smokeLine(countermeasures, trail.flare!)
    : trail.lineKilogramsPerMeter[index];

  section.sigmaMeters = section.isHead
    ? trail.flare!.light.radiusMeters
    : smokeSigma(
        trail.sigma0Meters[index],
        countermeasures._air.turbulenceSquareMetersPerCubicSecond,
        countermeasures._timer.timeSeconds - trail.bornSeconds[index],
      );

  // Two pixels wide at least, its smoke spread over that
  const drawn = Math.max(
    section.sigmaMeters,
    sight.pixelRadians * sight.distanceMeters,
  );

  // Seen end on, the ray crosses more of it
  const across = Math.max(
    scratchSide.crossVectors(scratchToward, scratchDirection).length(),
    drawn / Math.max(section.segmentMeters, drawn),
  );

  section.drawnMeters = drawn;
  section.tau =
    ((lit.smokeExtinctionSquareMetersPerKilogram * line) /
      (Math.sqrt(2 * Math.PI) * drawn * across)) *
    sight.meanTransmission;
};

/**
 * A flare's light, scattered to the eye by the smoke here.
 * @param flare The flare
 * @param asymmetry The smoke's
 * @returns Per unit of depth, before the exposure
 * @hot
 */
const scatterFlare = (flare: Burning, asymmetry: number): number => {
  const candelas = flare.light.intensityCandelas + flare.light.trailCandelas;
  const from = scratchNext.subVectors(scratchPoint, flare.position);
  const reach = from.length();
  const cosine = reach > 1e-6 ? from.dot(scratchToward) / reach : 0;

  return (
    (candelas * henyeyGreenstein(cosine, asymmetry)) /
    (reach * reach + section.sigmaMeters * section.sigmaMeters)
  );
};

/**
 * Its own flare's light at the head, where the smoke is in the flame and
 * hidden by it: what the segment behind it gets on average, I atan(L/σ) /
 * (L σ), its light running back along it.
 * @param flare The flare
 * @param asymmetry The smoke's
 * @returns Per unit of depth, before the exposure
 * @hot
 */
const scatterHead = (flare: Burning, asymmetry: number): number => {
  const candelas = flare.light.intensityCandelas + flare.light.trailCandelas;
  const { segmentMeters, sigmaMeters } = section;

  return (
    (candelas *
      henyeyGreenstein(-scratchDirection.dot(scratchToward), asymmetry) *
      Math.atan(segmentMeters / sigmaMeters)) /
    (Math.max(segmentMeters, 1e-3) * sigmaMeters)
  );
};

/**
 * The light the smoke here scatters to the eye: the sun's, the sky's, its
 * own flare's and the brightest others'.
 * @param countermeasures Whose it is
 * @param own The trail's own flare, while it burns
 * @hot
 */
const colorSection = (
  countermeasures: Countermeasures,
  own: Burning | null,
) => {
  const look = countermeasures._look;
  const { smokeAsymmetry, smokeAlbedo } = countermeasures._lit;
  let flares = 0;

  if (own) {
    flares = section.isHead
      ? scatterHead(own, smokeAsymmetry)
      : scatterFlare(own, smokeAsymmetry);
  }

  for (const flare of countermeasures._picked) {
    if (flare !== own) flares += scatterFlare(flare, smokeAsymmetry);
  }

  flares *= look.exposure;

  const sun =
    look.sunIntensity *
    henyeyGreenstein(-scratchSun.dot(scratchToward), smokeAsymmetry);

  for (let channel = 0; channel < 3; channel++) {
    sectionRgb[channel] =
      smokeAlbedo *
      sight.kept *
      sight.transmission[channel] *
      (look.sunColor[channel] * sun +
        look.skyColor[channel] * look.skyIntensity +
        countermeasures._color[channel] * flares);
  }
};

/**
 * The section's two sides, square to the trail and to the view, in the
 * group's frame.
 * @param camera The camera
 * @hot
 */
const spreadSection = (camera: PerspectiveCamera) => {
  const reach = SMOKE_SIGMAS * section.drawnMeters;

  scratchSide
    .subVectors(scratchPoint, scratchCamera)
    .cross(scratchDirection)
    .setLength(reach);

  if (!(scratchSide.lengthSq() > 0)) {
    scratchSide.set(reach, 0, 0).applyQuaternion(camera.quaternion);
  }

  scratchLeft.copy(scratchWorld).add(scratchSide).applyMatrix4(scratchMatrix);
  scratchRight.copy(scratchWorld).sub(scratchSide).applyMatrix4(scratchMatrix);
};

/**
 * Lay one trail.
 * @param countermeasures Whose it is
 * @param camera The camera
 * @param trail The trail
 * @param firstVertex Where in the mesh it starts
 * @returns Whether it was long enough to
 * @hot
 */
const layTrail = (
  countermeasures: Countermeasures,
  camera: PerspectiveCamera,
  trail: Smoke,
  firstVertex: number,
): boolean => {
  const hasHead = trail.flare !== null && trail.flare.light.radiusMeters > 0;
  const last = trail.count - (hasHead ? 0 : 1);

  if (last < 1) return false;

  for (let index = 0; index <= last; index++) {
    section.isHead = hasHead && index === last;
    placeSection(countermeasures, trail, index, last);
    measureSection(countermeasures, trail, index);
    colorSection(countermeasures, trail.flare);
    spreadSection(camera);
    laySection(firstVertex + index * 6, index, last, section.tau);
  }

  // Its unused segments, past its last point, drawn as nothing
  const geometry = countermeasures.smoke.geometry;
  const from = firstVertex + last * 6;
  const to = firstVertex + SMOKE_VERTICES;

  attributeArray(geometry, "smoke").fill(0, from * 2, to * 2);
  attributeArray(geometry, "position").fill(0, from * 3, to * 3);

  return true;
};

/**
 * Lay the smoke for this camera, just before it is drawn: a ribbon facing
 * it through each trail's points, with the light each scatters and its
 * depth there.
 * @param countermeasures Whose it is
 * @param renderer The renderer
 * @param scene The scene, for its fog
 * @param camera The camera
 * @hot
 * @internal
 */
export const drawSmoke = (
  countermeasures: Countermeasures,
  renderer: Renderer,
  scene: Object3D,
  camera: PerspectiveCamera,
) => {
  tick(countermeasures, renderer);
  sortMeshes(countermeasures, camera);

  const geometry = countermeasures.smoke.geometry;

  if (!camera.isPerspectiveCamera || countermeasures._smoke.length === 0) {
    drawNothing(geometry);

    return;
  }

  sight.from(renderer, scene, camera);
  startRibbon(geometry);
  scratchSun.fromArray(countermeasures._look.sunDirection).normalize();
  scratchOrigin.setFromMatrixPosition(countermeasures.group.matrixWorld);
  scratchMatrix.copy(countermeasures.group.matrixWorld).invert();

  // The camera from the group's origin, as the points are
  scratchCamera.copy(sight.camera).sub(scratchOrigin);

  let laid = 0;

  for (const trail of countermeasures._smoke) {
    if (layTrail(countermeasures, camera, trail, laid * SMOKE_VERTICES)) {
      laid++;
    }
  }

  if (laid > 0) drawLaid(geometry, laid * SMOKE_VERTICES);
  else drawNothing(geometry);
};
