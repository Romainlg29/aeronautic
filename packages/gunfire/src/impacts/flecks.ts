import { STANDARD_GRAVITY } from "@aeronautic/core";
import { Vector3 } from "three";

/** What a jet is made of: which of the settings' colours it has */
export type FleckKind = "smoke" | "soil" | "water";

/**
 * Something a hit threw out: a flash, a spark, or a jet of dust or water. Kept
 * in a pool, and written again for another. Where it is follows from its age.
 * @internal
 */
export type Fleck = {
  /** Where it left, metres from the group's origin, and the surface there */
  readonly from: Vector3;
  readonly normal: Vector3;

  /** Its velocity as it left, world axes, m/s, and its slower end's */
  readonly velocity: Vector3;
  readonly tailVelocity: Vector3;

  /** The air's velocity as it left: a wind that changes moves none of them */
  readonly wind: Vector3;

  /** How long the air takes to slow it by e, seconds */
  slowSeconds: number;

  /** How much of its weight the air does not hold up, 0 to 1 */
  weight: number;

  /** How wide it leaves, a Gaussian's σ, metres, and how fast that grows, m/s */
  sigmaMeters: number;
  spreadMetersPerSecond: number;

  bornSeconds: number;
  lifeSeconds: number;

  /** Candela for a light; the light it stops, as an area in m², for a jet */
  amount: number;
  kind: FleckKind;

  /** Its own number, 0 to 1 */
  seed: number;
};

/** @internal */
export const createFleck = (): Fleck => ({
  from: new Vector3(),
  normal: new Vector3(0, 1, 0),
  velocity: new Vector3(),
  tailVelocity: new Vector3(),
  wind: new Vector3(),
  slowSeconds: 1,
  weight: 1,
  sigmaMeters: 0,
  spreadMetersPerSecond: 0,
  bornSeconds: 0,
  lifeSeconds: 0,
  amount: 0,
  kind: "smoke",
  seed: 0,
});

/**
 * Seconds of its first speed a fleck has gone by now, its speed through the
 * air dying off as exp(-t / slowSeconds).
 * @hot
 */
const slowedSeconds = (fleck: Fleck, ageSeconds: number) =>
  fleck.slowSeconds * -Math.expm1(-ageSeconds / fleck.slowSeconds);

/**
 * Where a fleck is, some time after it left. It is exact for a drag in
 * proportion to its speed through the air, wind and weight and all.
 * @param fleck Which
 * @param velocity Its own, or its tail's
 * @param ageSeconds How long since it left
 * @param target Where to write it
 * @returns target: metres from the group's origin
 * @hot
 * @internal
 */
export const fleckPath = (
  fleck: Fleck,
  velocity: Vector3,
  ageSeconds: number,
  target: Vector3,
): Vector3 => {
  const slowed = slowedSeconds(fleck, ageSeconds);

  target
    .copy(fleck.from)
    .addScaledVector(velocity, slowed)
    .addScaledVector(fleck.wind, ageSeconds - slowed);
  target.y -=
    STANDARD_GRAVITY * fleck.weight * fleck.slowSeconds * (ageSeconds - slowed);

  return target;
};

/**
 * How wide a fleck is by now: spread as it was thrown, then by the air's
 * turbulence, whose σ² grows as ½ ε t³.
 * @param fleck Which
 * @param ageSeconds How long since it left
 * @param turbulenceSquareMetersPerCubicSecond The air's dissipation rate ε
 * @returns σ, metres
 * @hot
 * @internal
 */
export const fleckWidth = (
  fleck: Fleck,
  ageSeconds: number,
  turbulenceSquareMetersPerCubicSecond: number,
): number => {
  const thrown =
    fleck.sigmaMeters +
    fleck.spreadMetersPerSecond * slowedSeconds(fleck, ageSeconds);

  return Math.sqrt(
    thrown * thrown +
      0.5 *
        turbulenceSquareMetersPerCubicSecond *
        ageSeconds *
        ageSeconds *
        ageSeconds,
  );
};
