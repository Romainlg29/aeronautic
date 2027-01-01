import { SeenMiddle, sendQuads } from "@aeronautic/core";
import { Vector3, type Camera } from "three";
import type { SeaSpray } from "./SeaSpray";
import { SPRAY } from "./SprayPool";
import { SPRAY_ATTRIBUTES } from "./sprayMaterial";

/** How long the air a puff left with takes to slow, seconds. An estimate */
const SLOWING_SECONDS = 1.2;

/** How much of its path a puff widens by */
const SPREAD = 0.25;

/** A cloud lying on the water has its middle this high, in σ */
const RESTING_SIGMAS = Math.sqrt(2 / Math.PI);

const OLDEST_SECONDS = 20;
const APPEAR_SECONDS = 0.15;

/** Fainter than this through its middle, a puff is gone */
const FAINTEST = 2e-3;

const middle = new SeenMiddle();
const at = new Vector3();

/** The puff last moved: how wide it is, and how much light it stops */
const puffNow = { sigmaMeters: 1, sectionSquareMeters: 0 };

/**
 * Where a puff is by now, in `at`, and what is left of it, in `puffNow`.
 * @returns How deep it is through its middle, or 0 once it is gone
 * @hot
 */
const movePuff = (spray: SeaSpray, puff: number): number => {
  const { _pool: pool, _sea: sea, _drift: drift, _values: values } = spray;
  const { numbers } = pool;
  const slot = pool.at(puff);
  const age = spray._timer.timeSeconds - numbers[slot + SPRAY.bornSeconds];
  const mass = numbers[slot + SPRAY.massKilograms];

  if (!(mass > 0) || age > OLDEST_SECONDS) return 0;

  // It slows as it takes in the still air round it
  const slowed = SLOWING_SECONDS * (1 - Math.exp(-age / SLOWING_SECONDS));
  const across = numbers[slot + SPRAY.acrossMetersPerSecond] * slowed;
  const risen = numbers[slot + SPRAY.riseMetersPerSecond] * slowed;
  const spread =
    numbers[slot + SPRAY.sigmaMeters] +
    SPREAD * Math.sqrt(across * across + risen * risen);
  const sigma = Math.sqrt(
    spread * spread +
      0.5 * values.turbulenceSquareMetersPerCubicSecond * age * age * age,
  );
  const resting = RESTING_SIGMAS * sigma;
  const fallen = spray._fallMetersPerSecond * age;
  const height = Math.max(risen - fallen, 0) + resting;

  at.set(
    numbers[slot + SPRAY.x] + drift.x + numbers[slot + SPRAY.rightX] * across,
    numbers[slot + SPRAY.y] + drift.y + numbers[slot + SPRAY.rightY] * across,
    numbers[slot + SPRAY.z] + drift.z + numbers[slot + SPRAY.rightZ] * across,
  ).addScaledVector(sea.normal, height);

  // What has come down to the water is back in it
  const landed = Math.max(fallen - risen, 0) / (2 * resting);

  puffNow.sigmaMeters = sigma;
  puffNow.sectionSquareMeters =
    spray._extinction *
    mass *
    pool.shown(puff) *
    Math.min(age / APPEAR_SECONDS, 1) *
    Math.exp(-landed);

  return puffNow.sectionSquareMeters / (2 * Math.PI * sigma * sigma);
};

/** Line the puffs up, the farthest first. @hot */
const sortPuffs = (spray: SeaSpray, camera: Camera) => {
  const { _order: order, _pool: pool } = spray;

  order.begin();

  for (let puff = 0; puff < pool.used; puff++) {
    if (movePuff(spray, puff) < FAINTEST) continue;

    order.add(puff, -at.applyMatrix4(camera.matrixWorldInverse).z);
  }

  order.end();
};

/**
 * Write the puffs for a camera, just before they are drawn. In its own view:
 * on a globe the world's positions are too large for a shader's floats.
 * @param spray Whose they are
 * @param camera The camera
 * @hot
 * @internal
 */
export const drawSpray = (spray: SeaSpray, camera: Camera) => {
  const { _order: order, _pool: pool, mesh } = spray;
  const places = spray._places;
  const optics = spray._optics;
  const perMeter = 1 / (Math.sqrt(2 * Math.PI) * spray._quality.spacingMeters);

  sortPuffs(spray, camera);
  middle.begin();

  // One puff of nothing rather than none, so its pipeline is built early
  if (order.count === 0) optics[0] = 0;

  for (let place = 0; place < order.count; place++) {
    const puff = order.at(place);
    const depth = movePuff(spray, puff);
    const { sigmaMeters: sigma, sectionSquareMeters: section } = puffNow;
    const seed = pool.numbers[pool.at(puff) + SPRAY.seed];
    const slot = place * 4;

    // How deep the whole trail is there, and how much of it is over this puff
    const through = (section * perMeter) / sigma;

    at.applyMatrix4(camera.matrixWorldInverse);
    places[slot] = at.x;
    places[slot + 1] = at.y;
    places[slot + 2] = at.z;
    places[slot + 3] = sigma;
    optics[slot] = depth;
    optics[slot + 1] = seed;
    optics[slot + 2] = through * seed * seed;
    optics[slot + 3] = through;
    middle.add(at.x, at.y, at.z, sigma);
  }

  sendQuads(mesh.geometry, SPRAY_ATTRIBUTES, order.count);
  middle.sort(mesh, camera.matrixWorld);
};
