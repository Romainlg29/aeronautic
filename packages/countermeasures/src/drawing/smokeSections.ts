import { Vector3 } from "three";
import type { Countermeasures } from "../Countermeasures";
import { smokeLine, smokePoint, smokeSpeed } from "../airborne";
import type { Burning, Smoke } from "../countermeasuresState";
import {
  scratchCamera,
  scratchDirection,
  scratchNext,
  scratchPoint,
  scratchToward,
  sight,
} from "../scratch";
import { henyeyGreenstein } from "@aeronautic/core";
import { smokeSigma } from "../smoke";

/**
 * The smoke at one of a trail's points, or at its burning flare
 * @internal
 */
export type SmokeSection = {
  /** Where it is, from the camera, world axes, metres */
  position: Vector3;

  /** When the flare was there, on the clock, seconds */
  bornSeconds: number;

  /** How fast it flew there, m/s, and the smoke it left, kg/s */
  speed: number;
  kilogramsPerSecond: number;

  sigmaMeters: number;

  /** The flares' light it scatters to the camera, for what of it is stopped */
  glow: [number, number, number];
};

/** @internal */
export const createSection = (): SmokeSection => ({
  position: new Vector3(),
  bornSeconds: 0,
  speed: 0,
  kilogramsPerSecond: 0,
  sigmaMeters: 0,
  glow: [0, 0, 0],
});

/**
 * A flare's light, scattered to the eye by the smoke at `scratchPoint`.
 * @param flare The flare
 * @param asymmetry The smoke's
 * @param sigmaMeters How wide it is there
 * @returns Before the exposure
 * @hot
 */
const scatterFlare = (
  flare: Burning,
  asymmetry: number,
  sigmaMeters: number,
): number => {
  const candelas = flare.light.intensityCandelas + flare.light.trailCandelas;
  const from = scratchNext.subVectors(scratchPoint, flare.position);
  const reach = from.length();
  const cosine = reach > 1e-6 ? from.dot(scratchToward) / reach : 0;

  return (
    (candelas * henyeyGreenstein(cosine, asymmetry)) /
    (reach * reach + sigmaMeters * sigmaMeters)
  );
};

/**
 * Its own flare's light at the head, where the smoke is in the flame and
 * hidden by it: what the stretch behind it gets on average, I atan(L/σ) /
 * (L σ), its light running back along it.
 * @param countermeasures Whose it is
 * @param trail The trail
 * @param flare Its flare
 * @param sigmaMeters How wide it is there
 * @returns Before the exposure
 * @hot
 */
const scatterHead = (
  countermeasures: Countermeasures,
  trail: Smoke,
  flare: Burning,
  sigmaMeters: number,
): number => {
  const candelas = flare.light.intensityCandelas + flare.light.trailCandelas;

  smokePoint(countermeasures, trail, trail.count - 1, scratchNext);
  scratchDirection.subVectors(scratchPoint, scratchNext);

  const meters = Math.max(scratchDirection.length(), 1e-3);
  const cosine = -scratchDirection.dot(scratchToward) / meters;

  return (
    (candelas *
      henyeyGreenstein(cosine, countermeasures._lit.smokeAsymmetry) *
      Math.atan(meters / sigmaMeters)) /
    (meters * sigmaMeters)
  );
};

/** The light of its own flare and the brightest others. @hot */
const lightSection = (
  countermeasures: Countermeasures,
  trail: Smoke,
  isHead: boolean,
  target: SmokeSection,
) => {
  const { smokeAlbedo, smokeAsymmetry } = countermeasures._lit;
  const own = trail.flare;
  let flares = 0;

  scratchToward.copy(target.position).normalize().negate();

  if (own) {
    flares = isHead
      ? scatterHead(countermeasures, trail, own, target.sigmaMeters)
      : scatterFlare(own, smokeAsymmetry, target.sigmaMeters);
  }

  for (const flare of countermeasures._picked) {
    if (flare !== own) {
      flares += scatterFlare(flare, smokeAsymmetry, target.sigmaMeters);
    }
  }

  const scale = flares * smokeAlbedo * countermeasures._look.exposure;

  target.glow[0] = countermeasures._color[0] * scale;
  target.glow[1] = countermeasures._color[1] * scale;
  target.glow[2] = countermeasures._color[2] * scale;
};

/** What a point laid holds, spread since. @hot */
const readPoint = (
  countermeasures: Countermeasures,
  trail: Smoke,
  index: number,
  target: SmokeSection,
) => {
  const { timeSeconds } = countermeasures._timer;

  target.bornSeconds = trail.bornSeconds[index];
  target.speed = trail.speedMetersPerSecond[index];
  target.kilogramsPerSecond = trail.lineKilogramsPerMeter[index] * target.speed;
  target.sigmaMeters = smokeSigma(
    trail.sigma0Meters[index],
    countermeasures._air.turbulenceSquareMetersPerCubicSecond,
    timeSeconds - target.bornSeconds,
    trail.pushCubicMetersPerSecond[index],
  );
};

/** What its flare leaves now. @hot */
const readHead = (
  countermeasures: Countermeasures,
  flare: Burning,
  target: SmokeSection,
) => {
  target.bornSeconds = countermeasures._timer.timeSeconds;
  target.speed = smokeSpeed(flare);
  target.kilogramsPerSecond = smokeLine(countermeasures, flare) * target.speed;
  target.sigmaMeters = flare.light.radiusMeters;
};

/**
 * Read the smoke at one of a trail's points: past those it laid, at its flare.
 * @param countermeasures Whose it is
 * @param trail The trail
 * @param index Which point
 * @param target Where to write it
 * @hot
 * @internal
 */
export const readSection = (
  countermeasures: Countermeasures,
  trail: Smoke,
  index: number,
  target: SmokeSection,
) => {
  const isHead = index >= trail.count;

  smokePoint(countermeasures, trail, index, scratchPoint);
  target.position.subVectors(scratchPoint, scratchCamera);

  if (isHead) readHead(countermeasures, trail.flare!, target);
  else readPoint(countermeasures, trail, index, target);

  // Two pixels wide at least, its smoke spread over that
  target.sigmaMeters = Math.max(
    target.sigmaMeters,
    sight.pixelRadians * target.position.length(),
    1e-3,
  );
  lightSection(countermeasures, trail, isHead, target);
};
