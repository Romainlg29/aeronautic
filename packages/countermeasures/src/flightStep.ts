import type { Countermeasures } from "./Countermeasures";
import { layPoint, thinChaff, thinSmoke } from "./airborne";
import { readFlight } from "./conditions";
import type { Burning, Renderer } from "./countermeasuresState";
import { flareLight, grainAt } from "./flare";
import { fly, launch } from "./launch";
import { placeLights } from "./sceneLights";
import { scratchMatrix } from "./scratch";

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
  const now = performance.now();
  const last = countermeasures._lastMilliseconds;
  const delta =
    last >= 0 ? ((now - last) / 1000) * countermeasures.timeScale : 0;

  countermeasures._lastMilliseconds = now;
  countermeasures._deltaSeconds = delta;
  countermeasures._timeSeconds += delta;

  if (delta > 0) {
    countermeasures._glintStep = (countermeasures._glintStep + 1) % 4096;
  }
};

/** What left during the frame, flown for the share of it since */
const launchQueued = (countermeasures: Countermeasures) => {
  const { _queue: queue, _timeSeconds: timeSeconds } = countermeasures;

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

  if (litSeconds < flare.smoke.nextSeconds) return;

  const every = countermeasures._smokeEverySeconds;

  layPoint(countermeasures, flare.smoke, flare);
  flare.smoke.nextSeconds = (Math.floor(litSeconds / every) + 1) * every;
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
  placeVelocity(countermeasures);
  countermeasures._drift.addScaledVector(
    countermeasures._velocity,
    -countermeasures._deltaSeconds,
  );

  for (const flare of countermeasures._burning) {
    fly(countermeasures, flare, countermeasures._deltaSeconds);
  }

  launchQueued(countermeasures);
  dropBurntOut(countermeasures);

  for (const flare of countermeasures._burning) {
    burnFlare(countermeasures, flare);
  }

  thinSmoke(countermeasures);
  thinChaff(countermeasures);

  // Nothing in the air: start the drift again, keeping it small
  if (
    countermeasures._smoke.length === 0 &&
    countermeasures._clouds.length === 0
  ) {
    countermeasures._drift.set(0, 0, 0);
  }

  placeLights(countermeasures);
  countermeasures._count();
};
