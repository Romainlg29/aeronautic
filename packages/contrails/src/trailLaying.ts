import { Vector3, type Object3D } from "three";
import type { Contrails } from "./Contrails";
import {
  scratchVector,
  scratchFrameInverse,
  scratchMatrix,
  scratchRotation,
} from "./contrailsScratch";
import { PUFF_BLOCKS, puffTexel, puffLayers } from "./puffGeometry";
import { foldDirection } from "./foldDirection";
import { refreshPlume } from "./plumeState";
import { writePuffs } from "./puffs";
import type { ContrailEngine } from "./types";

/**
 * Where an engine's exhaust leaves, in the canonical frame.
 * @param contrails Whose it is
 * @param engine A position in the followed object's frame, or a node
 * @param target Where to write it
 * @returns target
 */
const enginePosition = (
  contrails: Contrails,
  engine: ContrailEngine,
  target: [number, number, number],
): [number, number, number] => {
  if (Array.isArray(engine)) {
    scratchVector
      .fromArray(engine as readonly number[] as number[])
      .applyMatrix4(scratchFrameInverse.copy(contrails._frame).invert());
  } else {
    const node = engine as Object3D;

    node.updateWorldMatrix(true, false);
    scratchVector
      .setFromMatrixPosition(node.matrixWorld)
      .applyMatrix4(
        scratchFrameInverse.copy(contrails.mesh.matrixWorld).invert(),
      );
  }

  target[0] = scratchVector.x;
  target[1] = scratchVector.y;
  target[2] = scratchVector.z;

  return target;
};

const wayBack = new Vector3();

/** Between two of a list's numbers. @hot */
const between = (values: Float64Array, at: number, share: number): number =>
  values[at] + (values[at + 1] - values[at]) * share;

/**
 * Each puff exactly where the exhaust of its age is, on each engine's trail:
 * laid from the path flown, not a curve through points, so a puff stays put
 * in the air however the path around it bends.
 * @param contrails Whose they are
 * @param drawn How many puffs
 * @hot
 */
const layPuffs = (contrails: Contrails, drawn: number) => {
  const { _written: written, _laid: laid } = contrails;
  const engines = contrails._airframe.engines;
  const puffAges = contrails._puffAges.subarray(0, drawn);

  for (let puff = 0; puff < drawn; puff++) puffAges[puff] = written[puff * 4];

  for (let engine = 0; engine < laid.centres.length; engine++) {
    enginePosition(
      contrails,
      engines[engine],
      contrails._enginePositions[engine],
    );
  }

  contrails._history.layAll(
    contrails._enginePositions,
    puffAges,
    contrails._trailFlight,
    laid,
  );
};

/**
 * One puff's texels: its name and its ice, then the plume's width there and
 * the way the trail runs back.
 * @param contrails Whose it is
 * @param puff Which puff
 * @param sigma The plume's width at its age
 * @param extinction The plume's extinction at its age
 * @hot
 */
const writePuff = (
  contrails: Contrails,
  puff: number,
  sigma: number,
  extinction: number,
) => {
  const { _laid: laid, _written: written } = contrails;
  const data = contrails._puffs.image.data as Float32Array;
  const trails = laid.centres.length;

  // Ice scales with the fuel the exhaust was left with, and the plume's
  // area with the air that fuel mixed with
  const ratio =
    Math.max(laid.fuelPerMeterKilograms[puff], 0) /
    Math.max(contrails._state.fuelPerMeterKilograms, 1e-12);
  const first = puffTexel(puff, 0, trails);
  const second = puffTexel(puff, 1, trails);

  data[first] = written[puff * 4 + 1];
  data[first + 1] = written[puff * 4 + 2];
  data[first + 2] = written[puff * 4 + 3];
  data[first + 3] = extinction * ratio;
  data[second] = sigma * Math.sqrt(ratio);
  data[second + 1] = laid.speedMetersPerSecond[puff];
  foldDirection(wayBack.fromArray(laid.back, puff * 3), data, second + 2);
};

/**
 * The plume at each puff's age, between the ages it is worked out at: both
 * only grow, so one walk along them.
 * @param contrails Whose it is
 * @param drawn How many puffs
 * @hot
 */
const writePlume = (contrails: Contrails, drawn: number) => {
  const { _ages: ages, _puffAges: puffAges } = contrails;
  let at = 0;

  for (let puff = 0; puff < drawn; puff++) {
    const age = puffAges[puff];

    while (at < ages.length - 2 && ages[at + 1] <= age) at++;

    const span = Math.max(ages[at + 1] - ages[at], 1e-9);
    const share = Math.min(Math.max((age - ages[at]) / span, 0), 1);

    writePuff(
      contrails,
      puff,
      between(contrails._sigma, at, share),
      between(contrails._extinction, at, share),
    );
  }
};

/** @hot */
const writeCentres = (contrails: Contrails, drawn: number) => {
  const { centres } = contrails._laid;
  const data = contrails._puffs.image.data as Float32Array;

  for (let engine = 0; engine < centres.length; engine++) {
    const from = centres[engine];

    for (let puff = 0; puff < drawn; puff++) {
      const texel = puffTexel(puff, PUFF_BLOCKS + engine, centres.length);

      data[texel] = from[puff * 3];
      data[texel + 1] = from[puff * 3 + 1];
      data[texel + 2] = from[puff * 3 + 2];
    }
  }
};

/**
 * Lay every puff back along the history, and hand them to the shader.
 * @param contrails Whose they are
 * @hot
 * @internal
 */
export const layTrails = (contrails: Contrails) => {
  if (contrails._plumeStale) refreshPlume(contrails);

  const {
    mesh,
    _puffs: texture,
    _levels: levels,
    _history: history,
  } = contrails;

  // Nothing condenses: nothing to lay, and nothing to send to the GPU
  if (levels.length === 0) {
    mesh.geometry.setDrawRange(0, 0);

    return;
  }

  const drawn = writePuffs(levels, history.timeSeconds, contrails._written);

  layPuffs(contrails, drawn);
  writePlume(contrails, drawn);
  writeCentres(contrails, drawn);

  // Only the layers with puffs in them: what is past them is never drawn
  for (let layer = 0; layer < puffLayers(drawn); layer++) {
    texture.addLayerUpdate(layer);
  }

  mesh.geometry.setDrawRange(0, drawn * contrails._laid.centres.length * 6);
  texture.needsUpdate = true;

  // Which way the air's axes are now, for the puffs scattered in it
  contrails.uniforms.air.value.setFromMatrix4(
    scratchMatrix.makeRotationFromQuaternion(
      scratchRotation.copy(history.attitude).invert(),
    ),
  );
};
