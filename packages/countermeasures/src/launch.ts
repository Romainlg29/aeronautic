import { STANDARD_GRAVITY } from "@aeronautic/core";
import { Vector3 } from "three";
import type { Countermeasures } from "./Countermeasures";
import { isPosition, type Burning, type Smoke } from "./countermeasuresState";
import { dragPerSpeed2, grainAt } from "./flare";
import type { Payload } from "./program";
import {
  scratchDirection,
  scratchOrigin,
  scratchPosition,
  scratchRelative,
} from "./scratch";
import { SMOKE_POINTS } from "./smoke";
import type { Dispenser } from "./types";

/**
 * The longest step a flare is flown in, seconds. Drag slows one by e in
 * 1 / (k v): 5 ms is a tenth of that at 250 m/s near sea level
 */
const MAX_STEP_SECONDS = 0.005;

const DOWN = [0, -1, 0] as const;

/**
 * Where a dispenser is in the world, and which way it throws, in
 * `scratchPosition` and `scratchDirection`.
 * @param countermeasures Whose it is
 * @param dispenser The dispenser
 */
const placeDispenser = (
  countermeasures: Countermeasures,
  { at, direction = DOWN }: Dispenser,
) => {
  const { matrixWorld } = isPosition(at) ? countermeasures.group : at;

  if (isPosition(at)) scratchPosition.set(...at).applyMatrix4(matrixWorld);
  else scratchPosition.setFromMatrixPosition(matrixWorld);

  scratchDirection.set(...direction).transformDirection(matrixWorld);
  scratchOrigin.setFromMatrixPosition(countermeasures.group.matrixWorld);
};

/** How far apart two trails' puffs are named: a prime, far past a trail's */
const NAMES_APART = 7_368_787;

const createSmoke = (index: number): Smoke => ({
  points: new Float64Array(SMOKE_POINTS * 3),
  bornSeconds: new Float64Array(SMOKE_POINTS),
  lineKilogramsPerMeter: new Float64Array(SMOKE_POINTS),
  sigma0Meters: new Float64Array(SMOKE_POINTS),
  speedMetersPerSecond: new Float64Array(SMOKE_POINTS),
  pushCubicMetersPerSecond: new Float64Array(SMOKE_POINTS),
  spanSeconds: new Float64Array(SMOKE_POINTS),
  puffs: new Uint16Array(SMOKE_POINTS),
  puffCount: 0,
  nameOffset: (index * NAMES_APART) % 2 ** 24,
  sections: Array.from({ length: SMOKE_POINTS }, () => null),
  count: 0,
  flare: null,
  nextSeconds: 0,
});

/** The oldest smoke goes first, past the most drawn, and its flare */
const dropOldestSmoke = ({
  _smoke: smoke,
  _burning: burning,
}: Countermeasures) => {
  const flare = smoke.shift()?.flare;

  if (flare) burning.splice(burning.indexOf(flare), 1);
};

/**
 * Let a flare go, from the dispenser and throw in `scratchPosition` and
 * `scratchDirection`.
 * @param countermeasures Whose it is
 * @param ageSeconds How long ago, seconds, within this frame
 */
const launchFlare = (countermeasures: Countermeasures, ageSeconds: number) => {
  const { _smoke: smokes, _quality: quality, _flare: make } = countermeasures;

  if (smokes.length >= quality.flares) dropOldestSmoke(countermeasures);

  const smoke = createSmoke(countermeasures._launched++);
  const flare: Burning = {
    position: scratchPosition.clone().sub(scratchOrigin),
    velocity: countermeasures._velocity
      .clone()
      .addScaledVector(scratchDirection, make.ejectionMetersPerSecond),
    section: countermeasures._wake,
    wash: new Vector3(),
    ageSeconds: 0,
    grain: grainAt(make, 0),
    light: { intensityCandelas: 0, trailCandelas: 0, radiusMeters: 0 },
    smoke,
    strength: 0,
    seen: {
      position: new Vector3(),
      velocity: new Vector3(),
      ageSeconds: 0,
      radiusMeters: 0,
      lit: false,
    },
  };

  smoke.flare = flare;
  smokes.push(smoke);
  countermeasures._burning.push(flare);
  fly(countermeasures, flare, ageSeconds);
};

/**
 * Let a cartridge's chaff go. The air stops its fibres within a metre: they
 * go only where it does, laid out ahead along the throw.
 * @param countermeasures Whose it is
 * @param ageSeconds How long ago, seconds, within this frame
 */
const launchChaff = (countermeasures: Countermeasures, ageSeconds: number) => {
  const { _clouds: clouds, _quality: quality, _chaff: chaff } = countermeasures;

  if (quality.chaff <= 0) return;

  // The oldest goes first, past the most drawn
  if (clouds.length >= quality.chaff) clouds.shift();

  const velocity = scratchRelative
    .copy(countermeasures._velocity)
    .addScaledVector(scratchDirection, chaff.ejectionMetersPerSecond);
  const speed = velocity.length();

  clouds.push({
    // Where the aircraft was then: it has flown on since
    position: scratchPosition
      .clone()
      .sub(scratchOrigin)
      .addScaledVector(countermeasures._velocity, -ageSeconds)
      .sub(countermeasures._drift),
    section: countermeasures._wake,
    direction:
      speed > 1e-6
        ? velocity.clone().multiplyScalar(1 / speed)
        : new Vector3(0, -1, 0),
    // Torn off over its path as it slows: as long as its speed has it
    lengthMeters: Math.max(
      (chaff.bloomLengthMeters * speed) / chaff.bloomAtMetersPerSecond,
      chaff.bloomWidthMeters,
    ),
    bornSeconds: countermeasures._timer.timeSeconds - ageSeconds,
    seed: Math.floor(Math.random() * 16_777_216),
    seen: new Vector3(),
    seenFrame: -1,
  });
};

/**
 * Let a cartridge go from a dispenser.
 * @param countermeasures Whose it is
 * @param index Which dispenser
 * @param ageSeconds How long ago, seconds, within this frame
 * @param payload A flare, or chaff
 * @internal
 */
export const launch = (
  countermeasures: Countermeasures,
  index: number,
  ageSeconds: number,
  payload: Payload,
) => {
  const dispenser = countermeasures._dispensers.at(index);

  if (!dispenser) return;

  placeDispenser(countermeasures, dispenser);

  if (payload === "chaff") launchChaff(countermeasures, ageSeconds);
  else launchFlare(countermeasures, ageSeconds);
};

/**
 * Fly a flare on: its drag in the wake's wind, its weight, and the aircraft
 * flying on from it.
 * @param countermeasures Whose it is
 * @param flare The flare
 * @param deltaSeconds How long, seconds
 * @hot
 * @internal
 */
export const fly = (
  countermeasures: Countermeasures,
  flare: Burning,
  deltaSeconds: number,
) => {
  // Nothing to draw past its burn: fly it no further than that
  const span = Math.min(
    deltaSeconds,
    countermeasures._endSeconds - flare.ageSeconds,
  );

  if (span <= 0) {
    flare.ageSeconds += deltaSeconds;

    return;
  }

  const steps = Math.ceil(span / MAX_STEP_SECONDS);
  const step = span / steps;
  const { velocity, wash } = flare;

  // Its grain halfway through: a frame burns off little of it
  grainAt(
    countermeasures._lit,
    flare.ageSeconds + span / 2 - countermeasures._lit.ignitionDelaySeconds,
    flare.grain,
  );

  const drag = dragPerSpeed2(
    countermeasures._lit,
    flare.grain,
    countermeasures._densityKilogramsPerCubicMeter,
  );

  // Through the air as the wake moves it, then back to the free stream
  velocity.sub(wash);

  for (let index = 0; index < steps; index++) {
    // Semi-implicit: the speed first, then where it takes it
    velocity.multiplyScalar(1 / (1 + drag * velocity.length() * step));
    velocity.y -= STANDARD_GRAVITY * step;

    flare.position
      .addScaledVector(velocity, step)
      .addScaledVector(wash, step)
      .addScaledVector(countermeasures._velocity, -step);
  }

  velocity.add(wash);

  flare.ageSeconds += deltaSeconds;
};
