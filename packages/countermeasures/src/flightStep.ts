import type { Countermeasures } from "./Countermeasures";
import { layPoint, thinChaff, thinSmoke } from "./airborne";
import { readFlight } from "./conditions";
import { carryAll } from "./carried";
import type { Burning, Renderer } from "./countermeasuresState";
import { flameStrength } from "./flame";
import { flareLight, grainAt } from "./flare";
import { fly, launch } from "./launch";
import { placeLights } from "./sceneLights";
import { scratchMatrix } from "./scratch";
import { leaveWake } from "./wake";

/** How the air flows past the flare being lit */
const airstream = {
  speedMetersPerSecond: 0,
  densityKilogramsPerCubicMeter: 0,
};

/**
 * The aircraft's velocity through the air in world axes, along its flight
 * path: against the free stream, as contrails' history flies it.
 * @hot
 */
const placeVelocity = (countermeasures: Countermeasures) => {
  const flight = countermeasures._flight;
  const cosBeta = Math.cos(flight.sideslipRadians);

  scratchMatrix.multiplyMatrices(
    countermeasures.group.matrixWorld,
    countermeasures._frame,
  );
  countermeasures._velocity
    .set(
      -Math.cos(flight.angleOfAttackRadians) * cosBeta,
      -Math.sin(flight.angleOfAttackRadians) * cosBeta,
      -Math.sin(flight.sideslipRadians),
    )
    .transformDirection(scratchMatrix)
    .multiplyScalar(Math.max(flight.airspeedMetersPerSecond, 0));
};

/** @hot */
const stepClock = (countermeasures: Countermeasures) => {
  const { _timer: timer, timeScale } = countermeasures;

  if (timer.step(timeScale) > 0) {
    countermeasures._glintStep = (countermeasures._glintStep + 1) % 4096;
  }
};

/** What left during the frame, flown for the share of it since */
const launchQueued = (countermeasures: Countermeasures) => {
  const { _queue: queue } = countermeasures;
  const { timeSeconds } = countermeasures._timer;

  while (queue.length > 0 && queue[0].timeSeconds <= timeSeconds) {
    const release = queue.shift()!;

    launch(
      countermeasures,
      release.dispenser,
      timeSeconds - release.timeSeconds,
      release.payload,
    );
  }
};

/**
 * Put out the flares burnt through, in place: each one's smoke ends where it
 * went out.
 * @hot
 */
const dropBurntOut = (countermeasures: Countermeasures) => {
  const burning = countermeasures._burning;
  let kept = 0;

  for (const flare of burning) {
    if (flare.ageSeconds < countermeasures._endSeconds) {
      burning[kept++] = flare;
      continue;
    }

    layPoint(countermeasures, flare.smoke, flare);
    flare.smoke.flare = null;
  }

  burning.length = kept;
};

/**
 * How brightly a flare burns now, and the smoke it leaves.
 * @param countermeasures Whose it is
 * @param flare The flare
 * @hot
 */
const burnFlare = (countermeasures: Countermeasures, flare: Burning) => {
  const lit = countermeasures._lit;
  const litSeconds = flare.ageSeconds - lit.ignitionDelaySeconds;

  // The igniter has still to light the grain
  if (litSeconds < 0) {
    flare.light.intensityCandelas = 0;
    flare.light.trailCandelas = 0;
    flare.light.radiusMeters = 0;

    return;
  }

  grainAt(lit, litSeconds, flare.grain);
  airstream.speedMetersPerSecond = flare.velocity.length();
  airstream.densityKilogramsPerCubicMeter =
    countermeasures._densityKilogramsPerCubicMeter;
  countermeasures._make.target = flare.light;
  flareLight(lit, flare.grain, airstream, countermeasures._make);

  // The smoke is what the grain burns, whatever light it gives
  flare.strength = flameStrength(lit, litSeconds, countermeasures._burnSeconds);
  flare.light.intensityCandelas *= flare.strength;
  flare.light.trailCandelas *= flare.strength;

  if (litSeconds < flare.smoke.nextSeconds) return;

  const every = countermeasures._smokeEverySeconds;

  layPoint(
    countermeasures,
    flare.smoke,
    flare,
    Math.min(
      litSeconds - Math.floor(litSeconds / every) * every,
      countermeasures._timer.deltaSeconds,
    ),
  );
  flare.smoke.nextSeconds = (Math.floor(litSeconds / every) + 1) * every;
};

/** What an app sees of a flare: where it is drawn, and how it flies. @hot */
const showFlare = (countermeasures: Countermeasures, flare: Burning) => {
  const { position, velocity } = flare.seen;

  position
    .setFromMatrixPosition(countermeasures.group.matrixWorld)
    .add(flare.position);
  velocity.copy(flare.velocity);
  flare.seen.ageSeconds = flare.ageSeconds;
  flare.seen.radiusMeters =
    flare.light.radiusMeters * Math.sqrt(flare.strength);
  flare.seen.lit = flare.light.radiusMeters > 0;
};

/**
 * The clock and everything that follows it, once a frame however many
 * cameras draw the flares.
 * @param countermeasures Whose it is
 * @param renderer The renderer
 * @hot
 * @internal
 */
export const tick = (countermeasures: Countermeasures, renderer: Renderer) => {
  if (renderer.info.frame === countermeasures._frameNumber) return;

  countermeasures._frameNumber = renderer.info.frame;
  readFlight(countermeasures);
  stepClock(countermeasures);
  carryAll(countermeasures);
  placeVelocity(countermeasures);
  countermeasures._drift.addScaledVector(
    countermeasures._velocity,
    -countermeasures._timer.deltaSeconds,
  );
  leaveWake(countermeasures);

  for (const flare of countermeasures._burning) {
    fly(countermeasures, flare, countermeasures._timer.deltaSeconds);
  }

  launchQueued(countermeasures);
  dropBurntOut(countermeasures);

  for (const flare of countermeasures._burning) {
    burnFlare(countermeasures, flare);
    showFlare(countermeasures, flare);
  }

  thinSmoke(countermeasures);
  thinChaff(countermeasures);

  // Nothing in the air: start the drift again, keeping it small
  if (
    countermeasures._smoke.length === 0 &&
    countermeasures._clouds.length === 0
  ) {
    countermeasures._drift.set(0, 0, 0);
    countermeasures._wake = null;
  }

  placeLights(countermeasures);
  countermeasures._listFlares();
  countermeasures._count();
};
