import { Vector3 } from "three";
import type { Countermeasures } from "./Countermeasures";
import { chaffSigmas } from "./airborne";
import type { Burning, Cloud, Smoke } from "./countermeasuresState";
import { smokeSigma } from "./smoke";
import { carry, sectionAt, type Carriage } from "./wake";

// What is in the air, carried by the wake it was left in
// See docs/design/countermeasures.md, "Carried by the wake"

/** What is being carried: one at a time, so nothing allocates */
const carriage: Carriage = { ageSeconds: 0, deltaSeconds: 0, sigmaMeters: 0 };

const at = new Vector3();
const sigmas = new Vector3();

/**
 * The wind of the wake on a burning flare over the frame, which drags it.
 * @hot
 */
const blowFlare = (countermeasures: Countermeasures, flare: Burning) => {
  const { deltaSeconds, timeSeconds } = countermeasures._timer;

  flare.wash.set(0, 0, 0);

  if (!flare.section || deltaSeconds <= 0) return;

  flare.wash.subVectors(flare.position, countermeasures._drift);
  at.copy(flare.wash);
  flare.section = sectionAt(flare.section, at);
  carriage.ageSeconds = timeSeconds - deltaSeconds - flare.section.bornSeconds;
  carriage.sigmaMeters = 0;
  carry(flare.section, at, carriage);
  flare.wash.subVectors(at, flare.wash).multiplyScalar(1 / deltaSeconds);
};

/** @hot */
const carrySmoke = (countermeasures: Countermeasures, smoke: Smoke) => {
  const fromSeconds =
    countermeasures._timer.timeSeconds - countermeasures._timer.deltaSeconds;
  const turbulence = countermeasures._air.turbulenceSquareMetersPerCubicSecond;

  for (let index = 0; index < smoke.count; index++) {
    const section = smoke.sections[index];

    if (!section) continue;

    carriage.ageSeconds = fromSeconds - section.bornSeconds;
    carriage.sigmaMeters = smokeSigma(
      smoke.sigma0Meters[index],
      turbulence,
      fromSeconds - smoke.bornSeconds[index],
      smoke.pushCubicMetersPerSecond[index],
    );
    carry(section, at.fromArray(smoke.points, index * 3), carriage);
    at.toArray(smoke.points, index * 3);
  }
};

/** @hot */
const carryCloud = (countermeasures: Countermeasures, cloud: Cloud) => {
  const { deltaSeconds, timeSeconds } = countermeasures._timer;
  const ageSeconds = timeSeconds - deltaSeconds - cloud.bornSeconds;

  if (!cloud.section) return;

  // From where it is, sunk since it left, and back to where that is from
  const sunkMeters = countermeasures._chaffFallMetersPerSecond * ageSeconds;

  carriage.ageSeconds = timeSeconds - deltaSeconds - cloud.section.bornSeconds;
  carriage.sigmaMeters = chaffSigmas(
    countermeasures,
    cloud,
    ageSeconds,
    sigmas,
  ).x;
  at.copy(cloud.position);
  at.y -= sunkMeters;
  carry(cloud.section, at, carriage);
  at.y += sunkMeters;
  cloud.position.copy(at);
};

/**
 * Carry the smoke and the chaff through the frame, and find the wind on each
 * flare. Before the aircraft flies on: everything is still where it was.
 * @param countermeasures Whose it is
 * @hot
 * @internal
 */
export const carryAll = (countermeasures: Countermeasures) => {
  carriage.deltaSeconds = countermeasures._timer.deltaSeconds;

  for (const flare of countermeasures._burning) {
    blowFlare(countermeasures, flare);
  }

  for (const smoke of countermeasures._smoke) {
    carrySmoke(countermeasures, smoke);
  }

  for (const cloud of countermeasures._clouds) {
    carryCloud(countermeasures, cloud);
  }
};
