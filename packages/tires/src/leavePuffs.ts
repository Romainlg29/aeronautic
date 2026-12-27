import { Vector3 } from "three";
import { PUFF_KIND, type PuffBirth } from "./PuffPool";
import type { Tires } from "./Tires";
import type { TireTrack } from "./TireTrack";
import {
  hydroplaningSpeed,
  isHydroplaning,
  rubberWorn,
  slideTread,
  slidingFriction,
  treadWetness,
} from "./spinUp";
import {
  dropDiameter,
  dropExtinction,
  dropFallSpeed,
  sprayElevation,
  sprayLaunchSpeed,
  waterDisplaced,
} from "./spray";

/** Of the rubber worn, what boils off as smoke rather than stays as grit */
const SMOKE_SHARE = 0.3;

/** Smoke of smouldering, not burning, stuff: Seader and Einhorn's, m²/kg */
const SMOKE_EXTINCTION = 4400;

/** How much of the tire's speed the air it drags along leaves with */
const DRAGGED_SHARE = 0.3;

/** Of the water thrown, what the airstream tears to mist */
const MIST_SHARE = 0.05;

/** A spin-up is short, so its smoke can take more puffs than the spray */
const SMOKE_FINER = 4;

/** Mist is left once every so many puffs of drops: it is wider, and lasts */
const MIST_EVERY = 3;

/** Of the launch speed, what goes along with the aircraft */
const FORWARD_SHARE = 0.4;

/** How far one puff's launch strays from the mean, as a share */
const STRAY = 0.25;

const up = new Vector3();
const across = new Vector3();
const birth: PuffBirth = {
  kind: PUFF_KIND.smoke,
  bornSeconds: 0,
  direction: new Vector3(),
  speedMetersPerSecond: 0,
  sigmaMeters: 0,
  fallMetersPerSecond: 0,
  sectionSquareMeters: 0,
};

/** The water thrown at this speed, worked out once a tire a frame */
const water = {
  launchMetersPerSecond: 0,
  elevationRadians: 0,

  /** Thrown to each side for each metre rolled */
  kilogramsPerMeter: 0,
  dropFallMetersPerSecond: 1,
  dropExtinction: 0,
  mistFallMetersPerSecond: 1,
  mistExtinction: 0,
};

/** How unevenly smoke and water come off: from none to twice the mean. @hot */
const clump = () => 2 * Math.random();

/** @hot */
const stray = () => 1 + STRAY * (2 * Math.random() - 1);

/**
 * Leave the puff in `birth` part of the way along what a tire rolled this frame.
 * @param tires Whose it is
 * @param track The tire
 * @param share How far along, 0 to 1
 * @param offsetMeters How far to its side
 * @hot
 */
const leaveAt = (
  tires: Tires,
  track: TireTrack,
  share: number,
  offsetMeters: number,
) => {
  const { before, contact } = track;

  // What the air carries is kept less how far the wind has gone, and so moves
  // with it
  const isCarried = birth.kind !== PUFF_KIND.drops;
  const drift = tires._drift;

  birth.bornSeconds =
    tires._timer.timeSeconds - (1 - share) * tires._timer.deltaSeconds;
  tires._puffs.add(
    birth,
    before.x +
      (contact.x - before.x) * share +
      across.x * offsetMeters -
      (isCarried ? drift.x : 0),
    before.y +
      (contact.y - before.y) * share +
      across.y * offsetMeters -
      (isCarried ? drift.y : 0),
    before.z +
      (contact.z - before.z) * share +
      across.z * offsetMeters -
      (isCarried ? drift.z : 0),
  );
};

/**
 * Leave the smoke made since the last puffs, shared among those due.
 * @param tires Whose it is
 * @param track The tire
 * @hot
 */
const leaveSmoke = (tires: Tires, track: TireTrack) => {
  const spacing = tires._quality.spacingMeters / SMOKE_FINER;
  const start = track.airborneShare;

  track.smokeMeters += track.movedMeters * (1 - start);

  const isDone = track.slide.slipMetersPerSecond <= 0;
  const due = Math.floor(track.smokeMeters / spacing);
  const count = isDone ? Math.max(due, 1) : due;

  if (count === 0) return;

  birth.kind = PUFF_KIND.smoke;
  birth.fallMetersPerSecond = 0;

  for (let puff = 0; puff < count; puff++) {
    birth.sectionSquareMeters = (clump() * track.smokeSquareMeters) / count;
    birth.direction.copy(track.heading);
    birth.sigmaMeters = 0.4 * track.widthMeters * stray();
    birth.speedMetersPerSecond =
      DRAGGED_SHARE * track.speedMetersPerSecond * stray();
    leaveAt(
      tires,
      track,
      start + ((puff + Math.random()) / count) * (1 - start),
      (Math.random() - 0.5) * track.widthMeters,
    );
  }

  track.smokeMeters = isDone ? 0 : track.smokeMeters - due * spacing;
  track.smokeSquareMeters = 0;
};

/**
 * Work out the water a tire throws at its speed.
 * @param tires Whose it is
 * @param track The tire
 * @hot
 */
const measureWater = (tires: Tires, track: TireTrack) => {
  const speed = track.speedMetersPerSecond;
  const density = tires._densityKilogramsPerCubicMeter;
  const liftOff = hydroplaningSpeed(track.pressurePascals);
  const launch = sprayLaunchSpeed(speed, liftOff);
  const drop = dropDiameter(launch, density);
  const mist = dropDiameter(speed, density);

  water.launchMetersPerSecond = launch;
  water.elevationRadians = sprayElevation(speed, liftOff);
  water.kilogramsPerMeter =
    waterDisplaced(tires._runway.waterDepthMeters, track.widthMeters) / 2;
  water.dropFallMetersPerSecond = dropFallSpeed(drop, density);
  water.dropExtinction = dropExtinction(drop);
  water.mistFallMetersPerSecond = dropFallSpeed(mist, density);
  water.mistExtinction = dropExtinction(mist);
};

/**
 * Throw a puff of drops, and now and then one of mist, to one side.
 * @param tires Whose it is
 * @param track The tire
 * @param share How far along this frame's roll
 * @param side 1 or -1
 * @hot
 */
const throwWater = (
  tires: Tires,
  track: TireTrack,
  share: number,
  side: number,
) => {
  const { elevationRadians, launchMetersPerSecond } = water;
  const spacing = tires._quality.spacingMeters;
  const elevation = elevationRadians * stray();
  const outward = Math.cos(elevation) * side;

  birth.kind = PUFF_KIND.drops;
  birth.direction
    .copy(track.heading)
    .multiplyScalar(FORWARD_SHARE * stray())
    .addScaledVector(across, outward)
    .addScaledVector(up, Math.sin(elevation))
    .normalize();
  birth.speedMetersPerSecond = launchMetersPerSecond * stray();
  birth.sigmaMeters = 0.3 * track.widthMeters;
  birth.fallMetersPerSecond = water.dropFallMetersPerSecond;
  birth.sectionSquareMeters =
    clump() *
    water.kilogramsPerMeter *
    spacing *
    (1 - MIST_SHARE) *
    water.dropExtinction;
  leaveAt(tires, track, share, side * 0.5 * track.widthMeters);

  if (Math.random() * MIST_EVERY >= 1) return;

  // Mist leaves with the air the tire drags along, upwards with the sheet
  birth.kind = PUFF_KIND.mist;
  birth.speedMetersPerSecond =
    DRAGGED_SHARE * track.speedMetersPerSecond * stray();
  birth.sigmaMeters = track.widthMeters;
  birth.fallMetersPerSecond = water.mistFallMetersPerSecond;
  birth.sectionSquareMeters =
    water.kilogramsPerMeter *
    spacing *
    MIST_EVERY *
    MIST_SHARE *
    water.mistExtinction;
  leaveAt(tires, track, share, side * track.widthMeters);
};

/**
 * Throw up the water in the way of a rolling tire.
 * @param tires Whose it is
 * @param track The tire
 * @hot
 */
const leaveSpray = (tires: Tires, track: TireTrack) => {
  const spacing = tires._quality.spacingMeters;
  const start = track.airborneShare;

  track.sprayMeters += track.movedMeters * (1 - start);

  const due = Math.floor(track.sprayMeters / spacing);

  if (due === 0) return;

  track.sprayMeters -= due * spacing;
  measureWater(tires, track);

  for (let puff = 0; puff < due; puff++) {
    const share = start + ((puff + Math.random()) / due) * (1 - start);

    throwWater(tires, track, share, 1);
    throwWater(tires, track, share, -1);
  }
};

/**
 * Spin a tire's wheel up for a frame, and add up the smoke that makes.
 * @param tires Whose it is
 * @param track The tire
 * @returns Whether the water carries it
 * @hot
 */
const spinWheel = (tires: Tires, track: TireTrack): boolean => {
  const runway = tires._runway;
  const { slide } = track;
  const speed = track.speedMetersPerSecond;
  const hydroplanes = isHydroplaning(
    runway.waterDepthMeters,
    speed,
    hydroplaningSpeed(track.pressurePascals, false),
  );

  // Once it has kept up it keeps up, however the speed is read: it smokes no
  // more until it has left the runway
  if (track.isSpunUp) {
    track.treadMetersPerSecond = speed;

    return false;
  }

  // Faster than the runway it does not smoke: it coasts down to it
  slide.slipMetersPerSecond = Math.max(speed - track.treadMetersPerSecond, 0);
  slide.treadKilograms = track.treadKilograms;
  slide.dragNewtons =
    slidingFriction(runway, hydroplanes) * Math.max(track.loadNewtons, 0);
  slideTread(slide, tires._timer.deltaSeconds * (1 - track.airborneShare));
  track.treadMetersPerSecond = speed - slide.slipMetersPerSecond;
  track.isSpunUp = slide.slipMetersPerSecond <= 0;
  track.smokeSquareMeters +=
    rubberWorn(slide.slidJoules) *
    SMOKE_SHARE *
    SMOKE_EXTINCTION *
    (1 - treadWetness(runway.waterDepthMeters));

  return hydroplanes && slide.slipMetersPerSecond > 0;
};

/**
 * Below this a tire neither smokes nor throws water: it is being parked.
 */
const SLOWEST_METERS_PER_SECOND = 1;

/** Less light stopped than this, for a whole tire, is not smoke */
const LEAST_SMOKE_SQUARE_METERS = 1e-3;

/**
 * Roll a tire for a frame: its wheel spun up, and what it leaves behind.
 * @param tires Whose it is
 * @param track The tire, on the ground
 * @returns Whether it hydroplanes
 * @hot
 * @internal
 */
export const rollTire = (tires: Tires, track: TireTrack): boolean => {
  if (track.speedMetersPerSecond < SLOWEST_METERS_PER_SECOND) {
    track.treadMetersPerSecond = track.speedMetersPerSecond;

    return false;
  }

  up.copy(tires._ground.normal);
  across.crossVectors(track.heading, up);

  const hydroplanes = spinWheel(tires, track);

  if (track.smokeSquareMeters > LEAST_SMOKE_SQUARE_METERS) {
    leaveSmoke(tires, track);
  }

  if (tires._runway.waterDepthMeters > 0) leaveSpray(tires, track);

  return hydroplanes;
};
