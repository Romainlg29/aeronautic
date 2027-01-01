import {
  foldDirection,
  GLOW_BLOCK,
  puffTexel,
  sendPuffs,
  writeSceneFog,
} from "@aeronautic/core";
import type { Object3D, PerspectiveCamera } from "three";
import type { Countermeasures } from "../Countermeasures";
import type { Renderer, Smoke } from "../countermeasuresState";
import { tick } from "../flightStep";
import {
  scratchCamera,
  scratchDirection,
  scratchOrigin,
  scratchPoint,
  sight,
} from "../scratch";
import { createSection, readSection } from "./smokeSections";
import { sortMeshes } from "./sortMeshes";

/** Puffs' names come round every so many, as core's puffGrids.ts counts them */
const NAMES = 2 ** 24;

/** The stretch being laid, from one point to the next: one at a time */
const stretch = {
  start: createSection(),
  end: createSection(),

  /** How long the flare took from one puff to the next */
  puffSeconds: 0,

  /** How far along it the puff is: of its time, then of its length */
  time: 0,
  length: 0,
};

/** @hot */
const mix = (from: number, to: number) => from + (to - from) * stretch.time;

/**
 * One puff's texels, as core's puffNodes.ts reads them.
 * @param countermeasures Whose it is
 * @param name Its name
 * @param puff Which puff of the texture
 * @hot
 */
const writePuff = (
  countermeasures: Countermeasures,
  name: number,
  puff: number,
) => {
  const { start, end, puffSeconds } = stretch;
  const { smokeAlbedo, smokeExtinctionSquareMetersPerKilogram: extinction } =
    countermeasures._lit;
  const data = countermeasures._puffs.image.data as Float32Array;
  const speed = mix(start.speed, end.speed);
  const first = puffTexel(puff, 0, 2);
  const second = puffTexel(puff, 1, 2);
  const third = puffTexel(puff, 2, 2);
  const glow = puffTexel(puff, GLOW_BLOCK, 2);

  scratchPoint.lerpVectors(start.position, end.position, stretch.length);
  data[first] = name % NAMES;
  data[first + 1] = puffSeconds;
  data[first + 2] = puffSeconds;
  data[first + 3] =
    (extinction * mix(start.kilogramsPerSecond, end.kilogramsPerSecond)) /
    speed;
  data[second] = mix(start.sigmaMeters, end.sigmaMeters);
  data[second + 1] = speed;
  foldDirection(scratchDirection, data, second + 2);
  data[third] = scratchPoint.x;
  data[third + 1] = scratchPoint.y;
  data[third + 2] = scratchPoint.z;
  data[third + 3] = 1 - smokeAlbedo;
  data[glow] = mix(start.glow[0], end.glow[0]);
  data[glow + 1] = mix(start.glow[1], end.glow[1]);
  data[glow + 2] = mix(start.glow[2], end.glow[2]);
};

/**
 * Lay the puffs of one stretch, each where its flare was when it left it: the
 * last one's come as the flare flies on.
 * @param countermeasures Whose it is
 * @param name The first one's name
 * @param puffs How many the stretch has
 * @param laid How many the texture has already
 * @returns How many it has now
 * @hot
 */
const layStretch = (
  countermeasures: Countermeasures,
  name: number,
  puffs: number,
  laid: number,
): number => {
  const { start, end, puffSeconds } = stretch;
  const seconds = end.bornSeconds - start.bornSeconds;
  const drawn = Math.min(Math.round(seconds / puffSeconds), puffs);
  const speeds = start.speed + end.speed;

  scratchDirection.subVectors(end.position, start.position);

  if (!(scratchDirection.lengthSq() > 1e-12)) scratchDirection.set(0, 1, 0);

  for (let index = 0; index < drawn; index++) {
    const time = Math.min(((index + 0.5) * puffSeconds) / seconds, 1);

    // It slows as it goes: evenly, from one speed to the other
    stretch.time = time;
    stretch.length =
      (time * (2 * start.speed + (end.speed - start.speed) * time)) / speeds;
    writePuff(countermeasures, name + index, laid + index);
  }

  return laid + drawn;
};

/**
 * Lay one trail's puffs.
 * @param countermeasures Whose it is
 * @param trail The trail
 * @param laid How many the texture has already
 * @returns How many it has now
 * @hot
 */
const layTrail = (
  countermeasures: Countermeasures,
  trail: Smoke,
  laid: number,
): number => {
  const hasHead = trail.flare !== null && trail.flare.light.radiusMeters > 0;
  const last = trail.count - (hasHead ? 0 : 1);
  let named = 0;
  let total = laid;

  if (last < 1) return laid;

  readSection(countermeasures, trail, 0, stretch.end);

  for (let index = 1; index <= last; index++) {
    const { start, end } = stretch;

    stretch.start = end;
    stretch.end = start;
    readSection(countermeasures, trail, index, stretch.end);

    // One laid before the quality was lowered may have more than there is
    // room for now
    const room = countermeasures._quality.puffs - named;
    const puffs = Math.min(trail.puffs[index - 1], room);

    if (puffs <= 0) continue;

    stretch.puffSeconds =
      Math.max(
        trail.spanSeconds[index - 1],
        stretch.end.bornSeconds - stretch.start.bornSeconds,
      ) / trail.puffs[index - 1];
    total = layStretch(countermeasures, trail.nameOffset + named, puffs, total);
    named += trail.puffs[index - 1];
  }

  return total;
};

/**
 * Lay the smoke for this camera, just before it is drawn: puffs along each
 * flare's path, from the camera, so the world's coordinates never meet the
 * GPU's short floats.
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

  const { smoke: mesh, _puffs: puffs } = countermeasures;
  let laid = 0;

  if (camera.isPerspectiveCamera) {
    sight.from(renderer, scene, camera);
    scratchOrigin.setFromMatrixPosition(countermeasures.group.matrixWorld);

    // The camera from the group's origin, as the points are
    scratchCamera.copy(sight.camera).sub(scratchOrigin);
    mesh.matrixWorld.makeTranslation(sight.camera);

    for (const trail of countermeasures._smoke) {
      laid = layTrail(countermeasures, trail, laid);
    }
  }

  sendPuffs(puffs, mesh.geometry, laid, countermeasures._hasLaid);
  countermeasures._hasLaid = laid > 0;
  writeSceneFog(countermeasures._smokeUniforms.fog, scene);
};
