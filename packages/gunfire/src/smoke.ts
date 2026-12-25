import type { Gunfire } from "./Gunfire";
import type { FiringMuzzle, SmokeLength } from "./shots";

/** How long a length of smoke is laid before the next, seconds */
const LENGTH_SECONDS = 0.05;

/** The thinnest smoke kept, as its optical depth through its middle */
const FAINTEST = 0.005;

/**
 * How wide the smoke has spread: in the inertial range, σ² grows as ε t³.
 * @param gunfire Whose it is
 * @param bornSeconds When it left
 * @returns σ, metres
 * @hot
 * @internal
 */
export const smokeWidth = (gunfire: Gunfire, bornSeconds: number): number => {
  const age = Math.max(gunfire._timer.timeSeconds - bornSeconds, 0);
  const { smokeRadiusMeters, turbulenceSquareMetersPerCubicSecond } =
    gunfire._values;

  return Math.sqrt(
    smokeRadiusMeters * smokeRadiusMeters +
      0.5 * turbulenceSquareMetersPerCubicSecond * age * age * age,
  );
};

const startLength = (gunfire: Gunfire, gun: FiringMuzzle) => {
  const before = gun.smoke;
  const smoke = gunfire._smoke.take(gunfire._quality.smoke);

  if (before && before !== smoke) {
    smoke.from.copy(before.to);
    smoke.fromSeconds = before.toSeconds;
  } else {
    smoke.from.copy(gun.position).sub(gunfire._drift);
    smoke.fromSeconds = gunfire._timer.timeSeconds;
  }

  smoke.squareMeters = 0;
  gun.smoke = smoke;
};

/**
 * Draw the smoke a muzzle is leaving on to where the muzzle is now.
 * @param gunfire Whose it is
 * @param gun The muzzle, firing
 * @hot
 * @internal
 */
export const laySmoke = (gunfire: Gunfire, gun: FiringMuzzle) => {
  const perSecond = gunfire._values.smokeSquareMetersPerSecond;

  if (!(perSecond > 0) || gunfire._quality.smoke < 1) return;

  if (
    !gun.smoke ||
    gun.smoke.toSeconds - gun.smoke.fromSeconds >= LENGTH_SECONDS
  ) {
    startLength(gunfire, gun);
  }

  const smoke = gun.smoke!;

  smoke.to.copy(gun.position).sub(gunfire._drift);
  smoke.toSeconds = gunfire._timer.timeSeconds;
  smoke.squareMeters = perSecond * (smoke.toSeconds - smoke.fromSeconds);
};

const isSeen = (gunfire: Gunfire, smoke: SmokeLength): boolean => {
  const sigma = smokeWidth(gunfire, smoke.fromSeconds);
  const length = Math.max(smoke.from.distanceTo(smoke.to), sigma);
  const depth = smoke.squareMeters / (Math.sqrt(2 * Math.PI) * sigma * length);
  const { visibilityMeters } = gunfire._values;

  return (
    depth >= FAINTEST &&
    gunfire._scratch.copy(smoke.from).add(gunfire._drift).lengthSq() <
      visibilityMeters * visibilityMeters
  );
};

/**
 * Let go of the smoke too thin or too far to see.
 * @param gunfire Whose it is
 * @hot
 * @internal
 */
export const thinSmoke = (gunfire: Gunfire) => {
  const { _smoke: smoke, _guns: guns } = gunfire;

  for (let index = smoke.count - 1; index >= 0; index--) {
    const length = smoke.items[index];
    let isLaying = false;

    for (const gun of guns) isLaying ||= gun.smoke === length;
    if (!isLaying && !isSeen(gunfire, length)) smoke.release(index);
  }
};
