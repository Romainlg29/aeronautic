import { sendQuads } from "@aeronautic/core";
import type {
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Object3D,
  PerspectiveCamera,
} from "three";
import type { Countermeasures } from "../Countermeasures";
import type { Burning, Renderer } from "../countermeasuresState";
import { flameFlicker } from "../flame";
import { tick } from "../flightStep";
import {
  scratchDirection,
  scratchOrigin,
  scratchWorld,
  sight,
} from "../scratch";
import { TRAIL_ATTRIBUTES, TRAIL_E_FOLDS } from "../trail";

/** A flame's σ against its radius: a disc as wide has the same area */
const SIGMA_SHARE = Math.SQRT1_2;

/**
 * Write one flare's flame, back along its path through the air.
 * @param countermeasures Whose it is
 * @param flare The flare
 * @param index Which quad
 * @hot
 */
const layFlame = (
  countermeasures: Countermeasures,
  flare: Burning,
  index: number,
) => {
  const { _make: make, _look: look, trail } = countermeasures;
  const { geometry } = trail;
  const head = geometry.getAttribute("flameHead") as InstancedBufferAttribute;
  const tail = geometry.getAttribute("flameTail") as InstancedBufferAttribute;
  const light = geometry.getAttribute("flameLight") as InstancedBufferAttribute;
  const litSeconds =
    flare.ageSeconds - countermeasures._lit.ignitionDelaySeconds;
  const brightest = make.luminousPerBand * make.radiance;

  // Only what it has left since it lit
  const seconds = Math.min(
    TRAIL_E_FOLDS *
      countermeasures._flare.glowTimeSeconds *
      flameFlicker(flare.ageSeconds) *
      flare.strength,
    Math.max(litSeconds, 0),
  );

  scratchWorld.copy(flare.position).add(scratchOrigin);
  sight.to(scratchWorld, countermeasures._extinction);
  scratchWorld.sub(sight.camera);
  scratchDirection.copy(flare.velocity).multiplyScalar(-seconds);

  // Two pixels wide at least, its light spread over that
  head.setXYZW(
    index,
    scratchWorld.x,
    scratchWorld.y,
    scratchWorld.z,
    Math.max(
      flare.light.radiusMeters * SIGMA_SHARE * Math.sqrt(flare.strength),
      sight.pixelRadians * sight.distanceMeters,
    ),
  );
  tail.setXYZW(
    index,
    scratchDirection.x,
    scratchDirection.y,
    scratchDirection.z,
    flare.light.trailCandelas / brightest,
  );

  const seen = brightest * look.exposure * sight.kept;

  light.setXYZW(
    index,
    sight.transmission[0] * seen,
    sight.transmission[1] * seen,
    sight.transmission[2] * seen,
    0,
  );
};

/**
 * Write every flare's flame for this camera, just before it is drawn, from
 * where it is. The shader turns each to the eye.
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

  const { trail, _burning: burning } = countermeasures;
  const geometry = trail.geometry as InstancedBufferGeometry;
  const count = camera.isPerspectiveCamera ? burning.length : 0;

  if (count === 0) {
    if (countermeasures._hasFlames) {
      geometry.getAttribute("flameTail").setW(0, 0);
      sendQuads(geometry, TRAIL_ATTRIBUTES, 0);
    }

    countermeasures._hasFlames = false;

    return;
  }

  sight.from(renderer, scene, camera);
  scratchOrigin.setFromMatrixPosition(countermeasures.group.matrixWorld);
  trail.matrixWorld.makeTranslation(sight.camera);

  for (let index = 0; index < count; index++) {
    layFlame(countermeasures, burning[index], index);
  }

  sendQuads(geometry, TRAIL_ATTRIBUTES, count);
  countermeasures._hasFlames = true;
};
