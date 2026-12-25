import { Vector3 } from "three";
import { foldDirection } from "../foldDirection";
import { puffTexel } from "../puffGeometry";
import { writePuffs } from "../puffs";
import { createPathPoint } from "./MotorPath";
import type { MissileSmoke } from "./MissileSmoke";
import type { MotorTrail } from "./MotorTrail";
import { missileSmokeSigma } from "./smokeWidth";

/** Puffs' names come round every so many, as puffs.ts counts them */
const NAMES = 2 ** 24;

/** The share of its length a trail thins away over, at its old end */
const FADING_SHARE = 0.25;

/**
 * No slower than this through the air, metres per second: a motor held still
 * would lay all its smoke in one place
 */
const SLOWEST_METERS_PER_SECOND = 20;

const point = createPathPoint();
const wayBack = new Vector3();
const span = { youngestSeconds: 0, oldestSeconds: 0 };
const spread = {
  nozzleSigmaMeters: 0,
  pushCubicMetersPerSecond: 0,
  turbulenceSquareMetersPerCubicSecond: 0,
};

/** The smoke at one puff, as `workSmoke` leaves it */
const smokeThere = { sigma: 0, extinction: 0, absorbed: 0, flown: 0 };

/**
 * How wide the smoke is at an age where `point` was read, and how much light
 * a metre of it stops: its solids', and its condensed water's.
 * @hot
 */
const workSmoke = (
  smoke: MissileSmoke,
  trail: MotorTrail,
  ageSeconds: number,
) => {
  const { _propellant: propellant } = trail;
  const density = smoke._state.air.densityKilogramsPerCubicMeter;
  const flown = Math.max(point.speedMetersPerSecond, SLOWEST_METERS_PER_SECOND);
  const burntPerMeter = point.kilogramsPerSecond / flown;

  spread.pushCubicMetersPerSecond = point.thrustNewtons / flown / density;

  const sigma = missileSmokeSigma(ageSeconds, spread);
  const airPerMeter = 2 * Math.PI * sigma * sigma * density;
  const solids =
    propellant.smokeYield * propellant.smokeExtinctionSquareMetersPerKilogram;
  const stopped =
    solids + trail._ice.at(airPerMeter / Math.max(burntPerMeter, 1e-9));
  const left = (smoke._smokeSeconds - ageSeconds) / smoke._smokeSeconds;

  smokeThere.sigma = sigma;
  smokeThere.flown = flown;
  smokeThere.extinction =
    burntPerMeter * stopped * Math.min(Math.max(left / FADING_SHARE, 0), 1);
  smokeThere.absorbed =
    (solids * (1 - propellant.smokeAlbedo)) / Math.max(stopped, 1e-9);
};

/**
 * One puff's texels, as puffNodes.ts reads them.
 * @param smoke Whose it is
 * @param trail Its trail
 * @param from Which puff of the trail
 * @param puff Which puff of the texture
 * @hot
 */
const writePuff = (
  smoke: MissileSmoke,
  trail: MotorTrail,
  from: number,
  puff: number,
) => {
  const { _written: written, _origin: origin, _drift: drift } = smoke;
  const data = smoke._puffs.image.data as Float32Array;
  const first = puffTexel(puff, 0, 1);
  const second = puffTexel(puff, 1, 1);
  const third = puffTexel(puff, 2, 1);

  data[first] = (written[from * 4 + 1] + trail._nameOffset) % NAMES;
  data[first + 1] = written[from * 4 + 2];
  data[first + 2] = written[from * 4 + 3];
  data[first + 3] = smokeThere.extinction;
  data[second] = smokeThere.sigma;
  data[second + 1] = smokeThere.flown;
  foldDirection(
    wayBack.set(point.backX, point.backY, point.backZ),
    data,
    second + 2,
  );
  data[third] = point.x + drift.x - origin.x;
  data[third + 1] = point.y + drift.y - origin.y;
  data[third + 2] = point.z + drift.z - origin.z;
  data[third + 3] = smokeThere.absorbed;
};

/**
 * Lay one motor's smoke where it was left, from its burn-out to where it lit.
 * @param smoke Whose it is
 * @param trail The motor's trail
 * @param laid How many puffs are laid already
 * @returns How many are now
 * @hot
 * @internal
 */
export const layMotor = (
  smoke: MissileSmoke,
  trail: MotorTrail,
  laid: number,
): number => {
  const now = smoke._timer.timeSeconds;

  if (trail._path.count < 2) return laid;

  span.youngestSeconds = Math.max(now - trail._outSeconds, 0);
  span.oldestSeconds = now - trail._litSeconds;
  spread.nozzleSigmaMeters = trail._nozzleSigmaMeters;
  spread.turbulenceSquareMetersPerCubicSecond =
    smoke._turbulenceSquareMetersPerCubicSecond;

  const drawn = writePuffs(trail._levels, now, smoke._written, span);

  trail._path.rewind();

  for (let index = 0; index < drawn; index++) {
    const age = smoke._written[index * 4];

    trail._path.read(now - age, point);
    workSmoke(smoke, trail, age);
    writePuff(smoke, trail, index, laid + index);
  }

  return laid + drawn;
};
