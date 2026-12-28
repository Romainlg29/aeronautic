import { STANDARD_GRAVITY } from "@aeronautic/core";
import { Vector3 } from "three";
import type { BulletImpacts } from "./BulletImpacts";
import type { Fleck, FleckKind } from "./flecks";

// What each surface throws out. The shares here are chosen by eye
// See docs/design/gunfire.md, "What a round hits"

/** How long the air takes to slow each, seconds */
const SPARK_SLOW_SECONDS = 0.25;
const DUST_SLOW_SECONDS = 0.22;
const WATER_SLOW_SECONDS = 4;

/** A hit in world axes, from the group's origin. One is kept and written again */
const struck = {
  at: new Vector3(),
  normal: new Vector3(),

  /** The way the round would glance off, unit length */
  glance: new Vector3(),

  /** What was hit's own velocity */
  carried: new Vector3(),
  scale: 1,
};

/** @internal */
export type StruckHit = typeof struck;

const across = new Vector3();
const thrown = new Vector3();

/** One of the ways square to the surface, at random, into `across`. */
const chooseAcross = () => {
  do {
    across.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5);
    across.addScaledVector(struck.normal, -across.dot(struck.normal));
  } while (across.lengthSq() < 1e-4);

  return across.normalize();
};

/** Point `thrown` so far off the surface's normal, whichever way round. */
const tilt = (radians: number) =>
  thrown
    .copy(chooseAcross())
    .multiplyScalar(Math.sin(radians))
    .addScaledVector(struck.normal, Math.cos(radians));

const between = (least: number, most: number) =>
  least + (most - least) * Math.random();

/** Write what every fleck of a hit has alike, thrown along `thrown`. */
const launch = (
  impacts: BulletImpacts,
  fleck: Fleck,
  speed: number,
  tailShare: number,
) => {
  fleck.from.copy(struck.at);
  fleck.normal.copy(struck.normal);
  fleck.velocity.copy(struck.carried).addScaledVector(thrown, speed);
  fleck.tailVelocity
    .copy(struck.carried)
    .addScaledVector(thrown, speed * tailShare);
  fleck.wind.fromArray(impacts._values.windMetersPerSecond);
  fleck.bornSeconds = impacts._timer.timeSeconds;
  fleck.seed = Math.random();
};

const takeJet = (impacts: BulletImpacts) =>
  impacts._jets.take(impacts._quality.jets);

/** A cloud of fine dust or smoke, that the air stops and holds up. */
const throwCloud = (
  impacts: BulletImpacts,
  cloud: {
    kind: FleckKind;
    heightMeters: number;
    seconds: number;
    squareMeters: number;
  },
) => {
  const fleck = takeJet(impacts);
  const { heightMeters } = cloud;

  // The air stops it after slowSeconds of its first speed: so high it goes
  launch(impacts, fleck, heightMeters / DUST_SLOW_SECONDS, 0.15);
  fleck.kind = cloud.kind;
  fleck.slowSeconds = DUST_SLOW_SECONDS;
  fleck.weight = 0.02;
  fleck.sigmaMeters = 0.03 * heightMeters;
  fleck.spreadMetersPerSecond = (0.15 * heightMeters) / DUST_SLOW_SECONDS;
  fleck.lifeSeconds = cloud.seconds * between(0.6, 1);
  fleck.amount = cloud.squareMeters;
};

/** A jet of water, that goes up and falls back by its weight. */
const throwJet = (
  impacts: BulletImpacts,
  heightMeters: number,
  squareMeters: number,
) => {
  const fleck = takeJet(impacts);
  const speed = Math.sqrt(2 * STANDARD_GRAVITY * heightMeters);

  launch(impacts, fleck, speed, 0.35);
  fleck.kind = "water";
  fleck.slowSeconds = WATER_SLOW_SECONDS;
  fleck.weight = 1;
  fleck.sigmaMeters = 0.015 * heightMeters;
  fleck.spreadMetersPerSecond = 0.05 * speed;
  fleck.lifeSeconds = (2 * speed) / STANDARD_GRAVITY;
  fleck.amount = squareMeters;
};

const throwFlash = (impacts: BulletImpacts) => {
  const { _values: values } = impacts;

  if (!(values.hitFlashCandelas > 0)) return;

  const flash = impacts._flashes.take(impacts._quality.sparks);

  thrown.set(0, 0, 0);
  launch(impacts, flash, 0, 1);

  // What was hit carries it on: it is gone before the air could stop it
  flash.slowSeconds = 1e3;
  flash.weight = 0;
  flash.sigmaMeters = values.hitFlashRadiusMeters * struck.scale;
  flash.spreadMetersPerSecond = 0;
  flash.lifeSeconds = values.hitFlashSeconds;
  flash.amount = values.hitFlashCandelas * struck.scale;
};

const throwSpark = (impacts: BulletImpacts) => {
  const { _values: values, _quality: quality } = impacts;
  const fleck = impacts._sparks.take(quality.sparks);

  // Round the way it glances off, and out of the surface
  tilt(between(0, 1.4)).addScaledVector(struck.glance, 0.9).normalize();
  launch(
    impacts,
    fleck,
    values.sparkSpeedMetersPerSecond * between(0.2, 1) * struck.scale,
    1,
  );
  fleck.slowSeconds = SPARK_SLOW_SECONDS;
  fleck.weight = 1;
  fleck.sigmaMeters = 0.01;
  fleck.spreadMetersPerSecond = 0;
  fleck.lifeSeconds = values.sparkSeconds * between(0.3, 1);
  fleck.amount = values.sparkCandelas * between(0.3, 1);
};

const hitMetal = (impacts: BulletImpacts) => {
  const { _values: values, _quality: quality } = impacts;
  const area = struck.scale * struck.scale;

  throwFlash(impacts);
  for (let index = 0; index < quality.sparksPerHit; index++) {
    throwSpark(impacts);
  }

  if (!(values.puffSquareMeters > 0)) return;

  for (let index = 0; index < 3; index++) {
    tilt(between(0, 0.8));
    throwCloud(impacts, {
      kind: "smoke",
      heightMeters: between(0.4, 1) * struck.scale,
      seconds: 0.9,
      squareMeters: (values.puffSquareMeters * area) / 3,
    });
  }
};

const hitSoil = (impacts: BulletImpacts) => {
  const { _values: values, _quality: quality } = impacts;
  const { scale } = struck;
  const count = quality.jetsPerHit;

  for (let index = 0; index < count; index++) {
    // One in three low and wide, round the foot of the others
    const isLow = index % 3 === 2;

    tilt(isLow ? between(0.9, 1.35) : between(0, 0.45));
    // Leaning on the way the round was going
    thrown.addScaledVector(struck.glance, 0.25).normalize();
    throwCloud(impacts, {
      kind: "soil",
      heightMeters:
        values.dustHeightMeters *
        scale *
        (isLow ? between(0.25, 0.5) : between(0.35, 1)),
      seconds: values.dustSeconds,
      squareMeters: (values.dustSquareMeters * scale * scale) / count,
    });
  }
};

const hitWater = (impacts: BulletImpacts) => {
  const { _values: values, _quality: quality } = impacts;
  const { scale } = struck;
  const count = quality.jetsPerHit;
  const heightMeters = values.splashHeightMeters * scale;
  const squareMeters = (values.splashSquareMeters * scale * scale) / count;

  for (let index = 0; index < count; index++) {
    // Two in five the crown, the others the column in the middle of it
    const isCrown = index % 5 > 2;

    tilt(isCrown ? between(0.5, 0.95) : between(0, 0.14));

    if (isCrown) {
      throwJet(impacts, heightMeters * between(0.15, 0.35), squareMeters);
    } else {
      throwJet(impacts, heightMeters * between(0.4, 1), squareMeters);
    }
  }

  // The finest of it hangs in the air
  for (let index = 0; index < 3; index++) {
    tilt(between(0, 0.6));
    throwCloud(impacts, {
      kind: "water",
      heightMeters: heightMeters * between(0.2, 0.5),
      seconds: 1.8,
      squareMeters: squareMeters * 1.5,
    });
  }
};

const THROWN = { metal: hitMetal, soil: hitSoil, water: hitWater } as const;

/**
 * Throw out what a round knocks from a surface.
 * @param impacts Whose it is
 * @param surface What was hit
 * @param write Fills the hit in, in world axes from the group's origin
 * @internal
 */
export const throwFlecks = (
  impacts: BulletImpacts,
  surface: keyof typeof THROWN,
  write: (hit: StruckHit) => void,
) => {
  write(struck);
  THROWN[surface](impacts);
};
