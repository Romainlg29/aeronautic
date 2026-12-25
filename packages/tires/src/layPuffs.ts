import { fogFactor } from "@aeronautic/core";
import {
  Vector3,
  type Color,
  type Fog,
  type FogExp2,
  type InstancedBufferAttribute,
  type InstancedBufferGeometry,
  type Matrix4,
  type Object3D,
  type PerspectiveCamera,
} from "three";
import { PUFF_KIND } from "./PuffPool";
import type { Tires } from "./Tires";
import { PUFF_ATTRIBUTES } from "./puffMaterial";
import {
  moveCloud,
  moveDrops,
  restingHeight,
  type CloudStart,
  type PuffMotion,
} from "./puffMotion";

/** Fainter than this through its middle, a puff is gone */
const FAINTEST = 2e-3;
const OLDEST_SECONDS = 30;

/**
 * A cloud's puffs are its eddies: half its spread is where they are, the other
 * half how big, as contrails' are. Their strays have a σ of 0.41
 */
const EDDY_SHARE = Math.SQRT1_2;
const STRAY_SIGMAS = EDDY_SHARE * Math.sqrt(6);

/** Further than this none is told apart from the next, in millimetres */
const FARTHEST_MILLIMETERS = 1e8;

/**
 * How each kind meets the light: what it scatters rather than absorbs, and how
 * far forward. Smoke's is an estimate; water absorbs nothing
 */
const SMOKE_ALBEDO = 0.92;
const SMOKE_ASYMMETRY = 0.6;
const WATER_ASYMMETRY = 0.8;

const start: CloudStart = {
  sigmaMeters: 0,
  speedMetersPerSecond: 0,
  fallMetersPerSecond: 0,
};
const motion: PuffMotion = { travelMeters: 0, fallenMeters: 0, sigmaMeters: 0 };
const at = new Vector3();
const sun = new Vector3();

/** The scene's fog while its puffs are laid */
const air: { fog: Fog | FogExp2 | null } = { fog: null };

/**
 * Move an eddy to its own place in its cloud, and on with the wind.
 * @param tires Whose it is
 * @param puff Which one
 * @param isAloft Whether the cloud has left the ground, and so has a lower half
 * @hot
 */
const scatterEddy = (tires: Tires, puff: number, isAloft: boolean) => {
  const { strays } = tires._puffs;
  const { normal } = tires._runway.ground;
  const spread = STRAY_SIGMAS * motion.sigmaMeters;
  const first = puff * 3;

  at.add(tires._drift);
  at.x += strays[first] * spread;
  at.y += strays[first + 1] * spread;
  at.z += strays[first + 2] * spread;
  motion.sigmaMeters *= EDDY_SHARE;

  if (isAloft) return;

  // On the ground what would be under it is over it
  const rise =
    (strays[first] * normal.x +
      strays[first + 1] * normal.y +
      strays[first + 2] * normal.z) *
    spread;

  if (rise < 0) at.addScaledVector(normal, -rise);
};

/**
 * Where a puff is now, in `at`, and how it has moved, in `motion`.
 * @param tires Whose it is
 * @param puff Which one
 * @returns How deep it is through its middle, or 0 once it is gone
 * @hot
 */
const movePuff = (tires: Tires, puff: number): number => {
  const { _puffs: puffs } = tires;
  const { normal } = tires._runway.ground;
  const age = tires._timeSeconds - puffs.bornSeconds[puff];
  const isDrops = puffs.kinds[puff] === PUFF_KIND.drops;
  const first = puff * 3;

  start.sigmaMeters = puffs.sigmas[puff];
  start.speedMetersPerSecond = puffs.speeds[puff];
  start.fallMetersPerSecond = puffs.falls[puff];

  if (isDrops) moveDrops(start, age, motion);
  else {
    moveCloud(
      start,
      age,
      tires._air.turbulenceSquareMetersPerCubicSecond,
      motion,
    );
  }

  const { travelMeters, sigmaMeters } = motion;
  const resting = restingHeight(sigmaMeters);
  const climbed =
    travelMeters *
    (puffs.directions[first] * normal.x +
      puffs.directions[first + 1] * normal.y +
      puffs.directions[first + 2] * normal.z);
  const height = climbed - motion.fallenMeters;

  // Drops land. A cloud stays over the ground, wetting it as its mist settles
  if (age > OLDEST_SECONDS || (isDrops && height < -sigmaMeters)) return 0;

  const lift = (isDrops ? height : Math.max(height, resting)) - climbed;
  const settled = isDrops ? 0 : motion.fallenMeters / (2 * resting);

  at.set(
    puffs.origins[first] + puffs.directions[first] * travelMeters,
    puffs.origins[first + 1] + puffs.directions[first + 1] * travelMeters,
    puffs.origins[first + 2] + puffs.directions[first + 2] * travelMeters,
  ).addScaledVector(normal, lift);
  if (!isDrops) scatterEddy(tires, puff, height > resting);

  return (
    (puffs.sections[puff] * puffs.shown(puff) * Math.exp(-settled)) /
    (2 * Math.PI * motion.sigmaMeters * motion.sigmaMeters)
  );
};

/** Henyey and Greenstein's phase, per steradian. @hot */
const phase = (cosine: number, asymmetry: number) => {
  const square = asymmetry * asymmetry;
  const turned = 1 + square - 2 * asymmetry * cosine;

  return (1 - square) / (4 * Math.PI * turned * Math.sqrt(turned));
};

/**
 * Write the light a puff scatters: the sun's, once, and the sky's with what of
 * the sun's has been scattered before.
 * @param tires Whose it is
 * @param slot Where in the attributes
 * @param puff Which one
 * @param tau How deep it is
 * @hot
 */
const lightPuff = (tires: Tires, slot: number, puff: number, tau: number) => {
  const isSmoke = tires._puffs.kinds[puff] === PUFF_KIND.smoke;
  const { _look: look, _attributes: attributes } = tires;
  const direct = attributes[1];
  const ambient = attributes[2];
  const distance = Math.max(at.length(), 1e-3);
  const fogged = fogFactor(air.fog, Math.max(-at.z, 0));
  const albedo = isSmoke ? SMOKE_ALBEDO : 1;
  const kept = (1 - fogged) * look.exposure * albedo;
  const single = phase(
    at.dot(sun) / distance,
    isSmoke ? SMOKE_ASYMMETRY : WATER_ASYMMETRY,
  );
  const multiple = (1 - Math.exp(-tau)) / (4 * Math.PI);

  for (let channel = 0; channel < 3; channel++) {
    const shine = look.sunColor[channel] * look.sunIntensity;

    direct[slot + channel] = kept * shine * single;
    ambient[slot + channel] =
      kept * (shine * multiple + look.skyColor[channel] * look.skyIntensity);
  }

  direct[slot + 3] = tau;
  ambient[slot + 3] = puff;

  if (fogged > 0) addFog(ambient, slot, fogged, air.fog!.color);
};

/** The fog's own light, in front of the puff. @hot */
const addFog = (
  ambient: Float32Array,
  slot: number,
  fogged: number,
  color: Color,
) => {
  ambient[slot] += fogged * color.r;
  ambient[slot + 1] += fogged * color.g;
  ambient[slot + 2] += fogged * color.b;
};

/**
 * Line the puffs up, the farthest first, dropping those that are gone.
 * @param tires Whose they are
 * @param toView The camera's
 * @returns How many
 * @hot
 */
const sortPuffs = (tires: Tires, toView: Matrix4): number => {
  const { _puffs: puffs, _order: order } = tires;
  let count = 0;

  for (let puff = 0; puff < puffs.used; puff++) {
    order[puff] = Infinity;

    if (puffs.sections[puff] <= 0) continue;

    if (movePuff(tires, puff) < FAINTEST) {
      puffs.sections[puff] = 0;
      continue;
    }

    const depth = Math.max(-at.applyMatrix4(toView).z, 0) * 1000;

    // Which one, behind how far it is: a plain sort of numbers lines them up
    order[puff] =
      Math.floor(Math.max(FARTHEST_MILLIMETERS - depth, 0)) * puffs.capacity +
      puff;
    count++;
  }

  if (count > 0) order.sort();

  return count;
};

/**
 * Send what was laid to the GPU, and only that.
 * @param geometry The puffs' geometry
 * @param count How many
 * @hot
 */
const upload = (geometry: InstancedBufferGeometry, count: number) => {
  geometry.instanceCount = count;

  for (const name of PUFF_ATTRIBUTES) {
    const values = geometry.getAttribute(name) as InstancedBufferAttribute;

    values.clearUpdateRanges();
    values.addUpdateRange(0, count * 4);
    values.needsUpdate = true;
  }
};

/**
 * Lay the puffs for a camera, just before they are drawn.
 * @param tires Whose they are
 * @param scene The scene, for its fog
 * @param camera The camera
 * @hot
 * @internal
 */
export const layPuffs = (
  tires: Tires,
  scene: Object3D,
  camera: PerspectiveCamera,
) => {
  const { _puffs: puffs, _order: order, mesh } = tires;
  const places = tires._attributes[0];
  const direct = tires._attributes[1];
  const toView = camera.matrixWorldInverse;

  air.fog = (scene as { fog?: Fog | FogExp2 | null }).fog ?? null;
  sun
    .fromArray(tires._look.sunDirection)
    .normalize()
    .transformDirection(toView);
  tires._sunView.value.copy(sun);

  const count = sortPuffs(tires, toView);

  // One of nothing, never none: see `createPuffGeometry`
  if (count === 0) {
    direct[3] = 0;
    upload(mesh.geometry, 1);

    return;
  }

  for (let index = 0; index < count; index++) {
    const puff = order[index] % puffs.capacity;
    const tau = movePuff(tires, puff);
    const slot = index * 4;

    at.applyMatrix4(toView);
    places[slot] = at.x;
    places[slot + 1] = at.y;
    places[slot + 2] = at.z;
    places[slot + 3] = motion.sigmaMeters;
    lightPuff(tires, slot, puff, tau);
  }

  upload(mesh.geometry, count);
};
