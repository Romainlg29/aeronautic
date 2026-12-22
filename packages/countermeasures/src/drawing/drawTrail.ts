import type { Object3D, PerspectiveCamera } from "three";
import type { Countermeasures } from "../Countermeasures";
import type { Burning, Renderer } from "../countermeasuresState";
import { tick } from "../flightStep";
import { drawLaid, drawNothing, laySection, startRibbon } from "../ribbon";
import {
  scratchDirection,
  scratchLeft,
  scratchMatrix,
  scratchOrigin,
  scratchPosition,
  scratchRight,
  scratchSide,
  scratchWorld,
  sectionRgb,
  sight,
} from "../scratch";
import {
  TRAIL_COLOR_STEPS,
  TRAIL_E_FOLDS,
  TRAIL_SEGMENTS,
  TRAIL_VERTICES,
} from "../trail";

/** The trail being laid: one at a time, so no flare allocates */
const streak = {
  lengthMeters: 0,

  /** How far back its light falls to 1/e */
  eFoldMeters: 0,
  radiusMeters: 0,

  /** How much of its length is across the view */
  across: 0,

  /** Its light a metre at its head, times the exposure and the fog's share */
  intensityPerMeter: 0,
};

/**
 * Measure a flare's trail from here, back along its path through the air.
 * @param countermeasures Whose it is
 * @param flare The flare
 * @returns Whether there is one
 * @hot
 */
const measureStreak = (
  countermeasures: Countermeasures,
  flare: Burning,
): boolean => {
  const speed = flare.velocity.length();

  streak.eFoldMeters = speed * countermeasures._flare.glowTimeSeconds;

  // Only what it has left since it lit, and nothing when still
  streak.lengthMeters = Math.min(
    TRAIL_E_FOLDS * streak.eFoldMeters,
    speed * (flare.ageSeconds - countermeasures._lit.ignitionDelaySeconds),
  );

  if (!(flare.light.trailCandelas > 0) || !(streak.lengthMeters > 1e-3)) {
    return false;
  }

  // The haze and the scene's fog over the whole trail as at its head
  scratchWorld.copy(flare.position).add(scratchOrigin);
  sight.to(scratchWorld, countermeasures._extinction);

  // Seen end on, all the trail's light is in one width
  scratchDirection.copy(flare.velocity).multiplyScalar(-1 / speed);
  scratchSide.subVectors(scratchWorld, sight.camera).normalize();
  streak.across = scratchSide.cross(scratchDirection).length();
  streak.radiusMeters = flare.light.radiusMeters;
  streak.intensityPerMeter =
    (flare.light.trailCandelas / streak.eFoldMeters) *
    sight.kept *
    countermeasures._look.exposure;

  return true;
};

/**
 * Its light some way back, redder as it cools.
 * @param countermeasures Whose it is
 * @param backMeters How far behind the flare
 * @param widthMeters How wide it is drawn there
 * @hot
 */
const colorStreak = (
  countermeasures: Countermeasures,
  backMeters: number,
  widthMeters: number,
) => {
  const eFolds = backMeters / streak.eFoldMeters;
  const luminance =
    (streak.intensityPerMeter * Math.exp(-eFolds)) /
    (widthMeters * Math.max(streak.across, widthMeters / streak.lengthMeters));
  const step =
    3 *
    Math.min(
      Math.round((eFolds * TRAIL_COLOR_STEPS) / TRAIL_E_FOLDS),
      TRAIL_COLOR_STEPS,
    );

  for (let channel = 0; channel < 3; channel++) {
    sectionRgb[channel] =
      countermeasures._trailColors[step + channel] *
      sight.transmission[channel] *
      luminance;
  }
};

/**
 * Lay the trail just measured.
 * @param countermeasures Whose it is
 * @param camera The camera
 * @param firstVertex Where in the mesh it starts
 * @hot
 */
const layStreak = (
  countermeasures: Countermeasures,
  camera: PerspectiveCamera,
  firstVertex: number,
) => {
  for (let index = 0; index <= TRAIL_SEGMENTS; index++) {
    const back = (streak.lengthMeters * index) / TRAIL_SEGMENTS;
    const at = scratchPosition
      .copy(scratchWorld)
      .addScaledVector(scratchDirection, back);

    // The flame's width, or two pixels' if that is wider, its light spread
    // over it
    const width = Math.max(
      2 * streak.radiusMeters,
      2 * sight.pixelRadians * at.distanceTo(sight.camera),
    );

    colorStreak(countermeasures, back, width);

    // Across the trail, square to it and to the view
    scratchSide.subVectors(at, sight.camera).cross(scratchDirection);

    if (scratchSide.lengthSq() < 1e-12) {
      scratchSide.set(0, 1, 0).applyQuaternion(camera.quaternion);
    }

    scratchSide.setLength(width / 2);
    scratchLeft.copy(at).add(scratchSide).applyMatrix4(scratchMatrix);
    scratchRight.copy(at).sub(scratchSide).applyMatrix4(scratchMatrix);
    laySection(firstVertex + index * 6, index, TRAIL_SEGMENTS);
  }
};

/**
 * Lay every flare's trail for this camera, just before it is drawn: a
 * ribbon facing it, back along the flare's path through the air.
 * @param countermeasures Whose it is
 * @param renderer The renderer
 * @param scene The scene, for its fog
 * @param camera The camera
 * @hot
 * @internal
 */
export const drawTrail = (
  countermeasures: Countermeasures,
  renderer: Renderer,
  scene: Object3D,
  camera: PerspectiveCamera,
) => {
  tick(countermeasures, renderer);

  const geometry = countermeasures.trail.geometry;

  if (!camera.isPerspectiveCamera || countermeasures._burning.length === 0) {
    drawNothing(geometry);

    return;
  }

  sight.from(renderer, scene, camera);
  startRibbon(geometry);
  scratchOrigin.setFromMatrixPosition(countermeasures.group.matrixWorld);
  scratchMatrix.copy(countermeasures.group.matrixWorld).invert();

  let laid = 0;

  for (const flare of countermeasures._burning) {
    if (!measureStreak(countermeasures, flare)) continue;

    layStreak(countermeasures, camera, laid * TRAIL_VERTICES);
    laid++;
  }

  if (laid > 0) drawLaid(geometry, laid * TRAIL_VERTICES);
  else drawNothing(geometry);
};
