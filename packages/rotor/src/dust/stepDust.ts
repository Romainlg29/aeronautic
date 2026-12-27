import { Vector3 } from "three";
import { LIFT_RINGS, ringWidth } from "../lifting";
import { wallJetHeight, wallJetSpeed } from "../outwash";
import type { Rotor } from "../Rotor";
import { PUFF_SECONDS, type DustCloud } from "./DustCloud";

/**
 * How strongly the wall jet's eddies stir it, over its peak speed: the
 * tips' vortices strike the ground with it
 */
const TURBULENCE = 0.3;

/** The eddies past the wall jet's reach, metres per second */
const STILL_AIR_EDDIES = 0.3;

/** How fast a puff spreads, over the eddies: the big ones carry it whole */
const SPREAD = 0.18;

const point = new Vector3();
const air = new Vector3();

/** A draw close to a normal one, σ = 1. @hot */
const normalDraw = (): number =>
  2 * (Math.random() + Math.random() + Math.random() - 1.5);

/**
 * Which ring a share of what is lifted comes from.
 * @hot
 */
const ringOf = (cumulative: Float64Array, share: number): number => {
  let ring = 0;

  while (ring < LIFT_RINGS - 1 && cumulative[ring] < share) ring++;

  return ring;
};

/**
 * Lift one puff off the ground, where the outwash rubs it hardest most often.
 * @hot
 */
const lift = (rotor: Rotor, cloud: DustCloud, massKilograms: number) => {
  const { _outwash: flow, _footprint: footprint } = rotor;
  const index = cloud.count++;
  const at = index * 3;
  const distance =
    (ringOf(rotor._liftedShares, Math.random()) + Math.random()) *
    ringWidth(flow);
  const angle = Math.random() * 2 * Math.PI;
  const height = wallJetHeight(flow, distance);
  const { positions, gusts } = cloud;

  positions[at] = footprint.x + Math.cos(angle) * distance - cloud.origin.x;
  positions[at + 1] =
    rotor._ground.groundY + 0.3 * height * Math.random() - cloud.origin.y;
  positions[at + 2] = footprint.z + Math.sin(angle) * distance - cloud.origin.z;
  gusts[at] = 0;
  gusts[at + 1] = TURBULENCE * wallJetSpeed(flow, distance) * Math.random();
  gusts[at + 2] = 0;
  cloud.massKilograms[index] = massKilograms;
  cloud.sigmaMeters[index] = (0.5 + 0.4 * Math.random()) * height;
  cloud.ageSeconds[index] = 0;
  cloud.seeds[index] = Math.random();
};

/**
 * Lift what leaves the ground during a frame, as whole puffs.
 * @hot
 */
const liftFrame = (rotor: Rotor, cloud: DustCloud, deltaSeconds: number) => {
  const lifted = rotor._liftedKilogramsPerSecond;

  if (!(lifted > 0)) {
    cloud.owed = 0;

    return;
  }

  const perSecond = cloud.capacity / PUFF_SECONDS;

  // Nothing in the air: the puffs are counted from here again
  if (cloud.count === 0) cloud.origin.copy(rotor._footprint);

  cloud.owed += perSecond * deltaSeconds;

  while (cloud.owed >= 1) {
    cloud.owed--;

    if (cloud.count < cloud.capacity) lift(rotor, cloud, lifted / perSecond);
  }
};

/**
 * Keep a puff over the ground, and take out of it what falls on it.
 * @hot
 */
const settle = (
  rotor: Rotor,
  cloud: DustCloud,
  index: number,
  deltaSeconds: number,
) => {
  const at = index * 3 + 1;
  const ground = rotor._ground.groundY - cloud.origin.y;
  const sigma = cloud.sigmaMeters[index];
  const lowest = ground + 0.35 * sigma;

  if (cloud.positions[at] < ground + sigma) {
    cloud.massKilograms[index] *= Math.exp(
      (-rotor._fallMetersPerSecond * deltaSeconds) / Math.max(sigma, 0.1),
    );
  }

  if (cloud.positions[at] >= lowest) return;

  cloud.positions[at] = lowest;
  cloud.gusts[at] = Math.abs(cloud.gusts[at]);
};

/**
 * Blow one puff about: the rotor's air carries it, the eddies stir it and
 * spread it, its grains fall and settle.
 * @returns Whether it is still in the air
 * @hot
 */
const blow = (
  rotor: Rotor,
  cloud: DustCloud,
  index: number,
  deltaSeconds: number,
): boolean => {
  const { positions, gusts, origin } = cloud;
  const at = index * 3;
  const flow = rotor._outwash;

  point.fromArray(positions, at).add(origin);
  rotor.airVelocityAt(point, air);

  const outX = point.x - rotor._footprint.x;
  const outZ = point.z - rotor._footprint.z;
  const distance = Math.sqrt(outX * outX + outZ * outZ);
  const jet = wallJetHeight(flow, distance);
  const above = (point.y - rotor._ground.groundY) / (4 * jet);
  const eddies =
    TURBULENCE * wallJetSpeed(flow, distance) * Math.exp(-above * above) +
    STILL_AIR_EDDIES;

  // Langevin's walk: each eddy lasts as long as it takes to turn over
  const kept = Math.exp(
    -deltaSeconds / Math.min(Math.max(jet / eddies, 0.3), 2),
  );
  const pushed = eddies * Math.sqrt(1 - kept * kept);

  for (let axis = 0; axis < 3; axis++) {
    gusts[at + axis] = gusts[at + axis] * kept + pushed * normalDraw();
  }

  positions[at] += (air.x + gusts[at]) * deltaSeconds;
  positions[at + 1] +=
    (air.y + gusts[at + 1] - rotor._fallMetersPerSecond) * deltaSeconds;
  positions[at + 2] += (air.z + gusts[at + 2]) * deltaSeconds;
  cloud.sigmaMeters[index] += SPREAD * eddies * deltaSeconds;
  cloud.ageSeconds[index] += deltaSeconds;
  settle(rotor, cloud, index, deltaSeconds);

  return cloud.ageSeconds[index] < PUFF_SECONDS;
};

/**
 * Move the cloud on by a frame.
 * @param rotor Whose it is
 * @param deltaSeconds The frame's length
 * @hot
 * @internal
 */
export const stepDust = (rotor: Rotor, deltaSeconds: number) => {
  const cloud = rotor._cloud;

  liftFrame(rotor, cloud, deltaSeconds);

  // From the last: the one that takes a gone one's place has been blown
  for (let index = cloud.count - 1; index >= 0; index--) {
    if (!blow(rotor, cloud, index, deltaSeconds)) cloud.remove(index);
  }
};
