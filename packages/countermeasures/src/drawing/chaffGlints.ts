import type { Countermeasures } from "../Countermeasures";
import {
  SUN_RADIUS_RADIANS,
  chaffBloom,
  glintShare,
  levelShadow,
  mirrorDensity,
} from "../chaff";
import type { Burning, Cloud } from "../countermeasuresState";
import {
  glintRgb,
  scratchNext,
  scratchPoint,
  scratchSun,
  scratchToward,
  sectionRgb,
  sight,
} from "../scratch";

/** A mirror turned every way sends the light every way alike */
const PHASE = 1 / (4 * Math.PI);

/**
 * The cloud being laid: one at a time, so none allocates
 * @internal
 */
export const seenCloud = {
  /** Its σ as drawn, across its path and along it, metres */
  acrossMeters: 0,
  alongMeters: 0,

  /** How far its fibres have levelled out, 0 to 1 */
  level: 0,

  /** Its fibres' cross-section from here, square metres */
  sectionSquareMeters: 0,

  /** Its depth through its middle, to the eye */
  tau: 0,

  /** How far its fibres turn against the half way over the frame, radians */
  sweepRadians: 0,

  /** A pixel's dipoles for each unit of depth */
  perDepth: 0,

  /** The glints each unit of drawn depth holds */
  glints: 0,
};

/** The light that comes by glints, summed over its sources */
const glinting = { total: 0, spread: 0, flares: 0 };

/**
 * How deep the cloud is and how many of its fibres a pixel holds. They level
 * out once the airstream lets them go, and a level fibre shows more of
 * itself from above than edge on.
 * @param countermeasures Whose it is
 * @param ageSeconds How long since it left
 * @hot
 * @internal
 */
export const measureFibres = (
  countermeasures: Countermeasures,
  ageSeconds: number,
) => {
  const level = chaffBloom(countermeasures._chaff, ageSeconds);
  const area = 2 * Math.PI * seenCloud.acrossMeters * seenCloud.alongMeters;
  const footprint = (2 * sight.pixelRadians * sight.distanceMeters) ** 2;

  seenCloud.level = level;
  seenCloud.sectionSquareMeters =
    countermeasures._chaffSectionSquareMeters *
    levelShadow(level, scratchToward.y);
  seenCloud.tau =
    (seenCloud.sectionSquareMeters / area) * sight.meanTransmission;
  seenCloud.perDepth =
    (countermeasures._chaffCount / seenCloud.sectionSquareMeters) * footprint;
};

/**
 * How far its fibres turn against the half way over the frame: their own
 * tumbling, and the view turning, which turns the half way half as much.
 * @param countermeasures Whose it is
 * @param cloud The cloud
 * @hot
 * @internal
 */
export const measureSweep = (
  countermeasures: Countermeasures,
  cloud: Cloud,
) => {
  const { _timer: timer, _frameNumber: frame } = countermeasures;
  const delta = timer.deltaSeconds;
  const distance = sight.distanceMeters;
  let turning = countermeasures._chaffTumbleRadiansPerSecond;

  if (cloud.seenFrame === frame - 1 && delta > 0) {
    cloud.seen.addScaledVector(scratchToward, -distance);

    const along = cloud.seen.dot(scratchToward);
    const moved = Math.sqrt(Math.max(cloud.seen.lengthSq() - along * along, 0));

    turning += moved / distance / delta / 2;
  }

  cloud.seen.copy(scratchToward).multiplyScalar(distance);
  cloud.seenFrame = frame;
  seenCloud.sweepRadians = turning * delta;
};

/**
 * Add a small source's light: it comes by glints, from the share of fibres
 * that catch it. How much of the cloud's mirror faces half way between the
 * source and the eye sets it: level fibres flash at the sun's reflection.
 * @param illuminance The source's, at the cloud
 * @param radiusRadians How wide the cloud sees it
 * @param tiltRadians How far from level the fibres lie
 * @returns The light the cloud sends to the eye
 * @hot
 */
const addSource = (
  illuminance: number,
  radiusRadians: number,
  tiltRadians: number,
): number => {
  const half = scratchNext.add(scratchToward).length();
  const mirror = mirrorDensity(
    seenCloud.level,
    tiltRadians,
    scratchNext.y / Math.max(half, 1e-6),
  );
  const light = PHASE * 2 * mirror * illuminance;

  if (light <= 0) return 0;

  const count =
    seenCloud.perDepth *
    glintShare(radiusRadians, half, seenCloud.sweepRadians, mirror);

  glinting.total += light;
  glinting.spread += (light * light) / count;

  return light;
};

/** @hot */
const addFlare = (countermeasures: Countermeasures, flare: Burning) => {
  const { acrossMeters } = seenCloud;

  scratchNext.subVectors(flare.position, scratchPoint);

  const reach = scratchNext.length();
  const candelas = flare.light.intensityCandelas + flare.light.trailCandelas;

  scratchNext.multiplyScalar(1 / Math.max(reach, 1e-3));

  return addSource(
    (candelas * countermeasures._look.exposure) /
      (reach * reach + acrossMeters * acrossMeters),
    Math.max(flare.light.radiusMeters, acrossMeters) / Math.max(reach, 1e-3),
    countermeasures._chaffTiltRadians,
  );
};

/**
 * The cloud's light: the sky's, from everywhere and so even, in
 * `sectionRgb`, and the sun's and each flare's, by glints, in `glintRgb`.
 * @param countermeasures Whose it is
 * @hot
 * @internal
 */
export const colorCloud = (countermeasures: Countermeasures) => {
  const look = countermeasures._look;

  glinting.total = 0;
  glinting.spread = 0;
  glinting.flares = 0;
  scratchNext.copy(scratchSun);

  const sunLight = addSource(
    look.sunIntensity,
    SUN_RADIUS_RADIANS,
    countermeasures._chaffTiltRadians,
  );

  for (const flare of countermeasures._burning) {
    glinting.flares += addFlare(countermeasures, flare);
  }

  const albedo = countermeasures._chaff.reflectance * sight.kept;

  for (let channel = 0; channel < 3; channel++) {
    const kept = albedo * sight.transmission[channel];

    sectionRgb[channel] = kept * look.skyColor[channel] * look.skyIntensity;
    glintRgb[channel] =
      kept *
      (look.sunColor[channel] * sunLight +
        countermeasures._color[channel] * glinting.flares);
  }

  // The drawn depth is the true one dimmed by the haze and the fog
  const { total, spread } = glinting;
  const { tau, acrossMeters, alongMeters, sectionSquareMeters } = seenCloud;

  seenCloud.glints =
    total > 0 && tau > 0
      ? (((total * total) / spread) * sectionSquareMeters) /
        (2 * Math.PI * acrossMeters * alongMeters * tau)
      : 0;
};
