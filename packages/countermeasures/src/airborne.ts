import type { Vector3 } from "three";
import type { Countermeasures } from "./Countermeasures";
import { chaffBloom } from "./chaff";
import type { Smoke, Burning, Cloud } from "./countermeasuresState";
import { dragPerSpeed2, massRate, terminalSpeed } from "./flare";
import { scratchAcross, scratchAlong } from "./scratch";
import {
  SMOKE_FAINTEST,
  SMOKE_POINTS,
  SMOKE_PUFFS_PER_WIDTH,
  smokeSigma,
} from "./smoke";

/**
 * How many puffs to leave from a point to the next: as its width asks, or its
 * share of what is left. It will soon fall no faster than its drag lets it, so
 * the stretches to come are that long.
 */
const allotPuffs = (countermeasures: Countermeasures, smoke: Smoke) => {
  const at = smoke.count - 1;
  const speed = smoke.speedMetersPerSecond[at];
  const settled = Math.min(
    speed,
    terminalSpeed(
      countermeasures._lit,
      countermeasures._densityKilogramsPerCubicMeter,
    ),
  );
  const stretches = Math.max(SMOKE_POINTS - 1 - smoke.count, 0);
  const left = Math.max(countermeasures._quality.puffs - smoke.puffCount, 0);
  const share = (left * speed) / (speed + stretches * settled);
  const asked =
    (SMOKE_PUFFS_PER_WIDTH * speed * countermeasures._smokeEverySeconds) /
    Math.max(smoke.sigma0Meters[at], 0.01);
  const puffs = Math.ceil(Math.min(asked, share, left));

  smoke.spanSeconds[at] = countermeasures._smokeEverySeconds;
  smoke.puffs[at] = puffs;
  smoke.puffCount += puffs;
};

/**
 * Leave a point of smoke where a flare is: what it burns to a metre of
 * its path through the air, ρ r S Y over its speed, as wide as its flame.
 * @param countermeasures Whose it is
 * @param smoke The smoke
 * @param flare Its flare
 * @param lateSeconds How long since it was there
 * @internal
 */
export const layPoint = (
  countermeasures: Countermeasures,
  smoke: Smoke,
  flare: Burning,
  lateSeconds = 0,
) => {
  if (smoke.count >= SMOKE_POINTS - 1) return;

  const at = smoke.count++;

  scratchAlong
    .subVectors(flare.position, countermeasures._drift)
    .addScaledVector(flare.velocity, -lateSeconds)
    .toArray(smoke.points, at * 3);
  smoke.bornSeconds[at] = countermeasures._timer.timeSeconds - lateSeconds;
  smoke.speedMetersPerSecond[at] = smokeSpeed(flare);
  smoke.pushCubicMetersPerSecond[at] = smokePush(countermeasures, flare);
  smoke.lineKilogramsPerMeter[at] = smokeLine(countermeasures, flare);
  smoke.sigma0Meters[at] = flare.light.radiusMeters;
  smoke.sections[at] = flare.section;
  allotPuffs(countermeasures, smoke);
};

/**
 * The smoke a flare leaves a metre of its path now, kg/m.
 * @param countermeasures Whose it is
 * @param flare The flare
 * @returns What it burns a second, as smoke, over its speed
 * @internal
 */
export const smokeLine = (
  countermeasures: Countermeasures,
  flare: Burning,
): number => {
  const lit = countermeasures._lit;

  return (massRate(lit, flare.grain) * lit.smokeYield) / smokeSpeed(flare);
};

/**
 * How fast a flare leaves its smoke behind. Near still it piles up where it
 * is: spread no thinner than over the flame's own width each second.
 * @param flare The flare
 * @returns Metres per second
 * @internal
 */
export const smokeSpeed = (flare: Burning): number =>
  Math.max(flare.velocity.length(), 2 * flare.light.radiusMeters, 1e-3);

/** The push a flare's drag gives each metre of air, over its density, m³/s */
const smokePush = (countermeasures: Countermeasures, flare: Burning) => {
  const density = countermeasures._densityKilogramsPerCubicMeter;
  const drag = dragPerSpeed2(countermeasures._lit, flare.grain, density);

  return (
    (flare.grain.massKilograms * drag * flare.velocity.length()) /
    Math.max(density, 1e-6)
  );
};

/**
 * Let the smoke go once it has spread too thin to see, or the air has
 * taken it past the day's visibility from the aircraft
 * @internal
 */
export const thinSmoke = (countermeasures: Countermeasures) => {
  const smoke = countermeasures._smoke;
  const lit = countermeasures._lit;
  const reach2 = countermeasures._air.visibilityMeters ** 2;
  let kept = 0;

  for (const trail of smoke) {
    let seen = trail.flare !== null;

    for (let index = 0; index < trail.count && !seen; index++) {
      const sigma = smokeSigma(
        trail.sigma0Meters[index],
        countermeasures._air.turbulenceSquareMetersPerCubicSecond,
        countermeasures._timer.timeSeconds - trail.bornSeconds[index],
        trail.pushCubicMetersPerSecond[index],
      );
      const tau =
        (lit.smokeExtinctionSquareMetersPerKilogram *
          trail.lineKilogramsPerMeter[index]) /
        (Math.sqrt(2 * Math.PI) * Math.max(sigma, 1e-3));
      const x = trail.points[index * 3] + countermeasures._drift.x;
      const y = trail.points[index * 3 + 1] + countermeasures._drift.y;
      const z = trail.points[index * 3 + 2] + countermeasures._drift.z;

      seen = tau >= SMOKE_FAINTEST && x * x + y * y + z * z < reach2;
    }

    if (seen) smoke[kept++] = trail;
  }

  smoke.length = kept;
};

/**
 * A cloud's σ now, across and along its path, metres: bloomed, then
 * spread by the air's turbulence as the smoke is.
 * @param countermeasures Whose it is
 * @param cloud The cloud
 * @param ageSeconds How long since it left
 * @param target Where to write them, across then along
 * @internal
 */
export const chaffSigmas = (
  countermeasures: Countermeasures,
  cloud: Cloud,
  ageSeconds: number,
  target: Vector3,
) => {
  const chaff = countermeasures._chaff;
  const bloom = chaffBloom(chaff, ageSeconds);

  // The packet a cartridge wide before it opens
  const across = Math.max((chaff.bloomWidthMeters / 4) * bloom, 0.0127);
  const along = Math.max((cloud.lengthMeters / 4) * bloom, across);
  const turbulence = countermeasures._air.turbulenceSquareMetersPerCubicSecond;

  return target.set(
    smokeSigma(across, turbulence, ageSeconds),
    smokeSigma(along, turbulence, ageSeconds),
    0,
  );
};

/**
 * Where a cloud's middle is now, from the group's origin in world axes:
 * half its length on from where it was let go, as far as it has bloomed,
 * carried by the wake and sunk since.
 * @param countermeasures Whose it is
 * @param cloud The cloud
 * @param ageSeconds How long since it left
 * @param target Where to write it
 * @returns target
 * @internal
 */
export const chaffMiddle = (
  countermeasures: Countermeasures,
  cloud: Cloud,
  ageSeconds: number,
  target: Vector3,
): Vector3 => {
  return target
    .copy(cloud.position)
    .add(countermeasures._drift)
    .addScaledVector(
      cloud.direction,
      (cloud.lengthMeters / 2) * chaffBloom(countermeasures._chaff, ageSeconds),
    )
    .setY(target.y - countermeasures._chaffFallMetersPerSecond * ageSeconds);
};

/**
 * Let a cloud go once it has spread too thin to see even end on, or the
 * air has taken it past the day's visibility from the aircraft
 * @internal
 */
export const thinChaff = (countermeasures: Countermeasures) => {
  const clouds = countermeasures._clouds;
  const reach2 = countermeasures._air.visibilityMeters ** 2;
  let kept = 0;

  for (const cloud of clouds) {
    const ageSeconds = countermeasures._timer.timeSeconds - cloud.bornSeconds;
    const across = chaffSigmas(
      countermeasures,
      cloud,
      ageSeconds,
      scratchAcross,
    ).x;
    const tau =
      countermeasures._chaffSectionSquareMeters /
      (2 * Math.PI * across * across);
    const distance2 = chaffMiddle(
      countermeasures,
      cloud,
      ageSeconds,
      scratchAlong,
    ).lengthSq();

    if (tau >= SMOKE_FAINTEST && distance2 < reach2) clouds[kept++] = cloud;
  }

  clouds.length = kept;
};

/**
 * Where a smoke trail's point is now, from the group's origin in world
 * axes: one it laid, or its burning flare's head past them.
 * @param countermeasures Whose it is
 * @param trail The trail
 * @param index Which point
 * @param target Where to write it
 * @returns target
 * @internal
 */
export const smokePoint = (
  countermeasures: Countermeasures,
  trail: Smoke,
  index: number,
  target: Vector3,
): Vector3 => {
  if (index >= trail.count) return target.copy(trail.flare!.position);

  return target.fromArray(trail.points, index * 3).add(countermeasures._drift);
};
