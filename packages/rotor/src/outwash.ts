import type { Vector3 } from "three";
import { inducedVelocity } from "./momentum";

// The downwash: a column of air under the disc that strikes the ground, turns
// and runs out along it as a wall jet. See docs/design/rotor.md

/** How the jet's peak speed falls with the distance: a free exponent of -1.143 */
const DECAY_EXPONENT = 1.143;

/** How its height grows with it, and how high it is where it starts */
const GROWTH_EXPONENT = 1.028;
const START_HEIGHT = 0.235;

/** Where the wall jet starts to slow: the contracted wake's width, in radii */
const JET_START = Math.SQRT2;

/** sech²(0.8814) is a half: the profile is half its peak at one half-height */
const PROFILE = 0.8814;

/** How far a free jet keeps its core, in its own widths */
const CORE_WIDTHS = 4;

/** Turbulent skin friction under a wall jet: u* over the peak speed */
const FRICTION_SHARE = 0.05;

/** What a rotor's downwash comes to at the ground. */
export type Outwash = {
  /** The rotor's radius, metres */
  radiusMeters: number;

  /** How high its hub is over the ground, metres */
  heightMeters: number;

  /** How fast the air goes down through the disc, metres per second */
  inducedMetersPerSecond: number;

  /** The wall jet's peak speed, where it is fastest, metres per second */
  peakMetersPerSecond: number;

  /** How far aft of the hub the wake strikes the ground, metres */
  aftMeters: number;
};

/** What sets a rotor's outwash. */
export type OutwashInput = {
  thrustNewtons: number;
  radiusMeters: number;
  heightMeters: number;
  densityKilogramsPerCubicMeter: number;
  airspeedMetersPerSecond?: number;
};

/**
 * What a rotor's downwash comes to at the ground: how fast the air runs out
 * along it, and where it strikes.
 * @param input What it lifts, its size, its height, the air and its airspeed
 * @returns The outwash
 * @example
 * ```tsx
 * import { outwash } from "@aeronautic/rotor/physics";
 *
 * const hover = outwash({
 *   thrustNewtons: 78_450,
 *   radiusMeters: 8.18,
 *   heightMeters: 10,
 *   densityKilogramsPerCubicMeter: 1.225,
 * });
 *
 * console.log(hover.peakMetersPerSecond); // about 23
 * ```
 */
export const outwash = ({
  thrustNewtons,
  radiusMeters,
  heightMeters,
  densityKilogramsPerCubicMeter,
  airspeedMetersPerSecond = 0,
}: OutwashInput): Outwash => {
  const height = Math.max(heightMeters, 0);
  const induced = inducedVelocity(
    thrustNewtons,
    radiusMeters,
    densityKilogramsPerCubicMeter,
    airspeedMetersPerSecond,
  );
  const wake = 2 * induced;

  // The ground slows the air through the disc, by the FAA's fit
  const slowed = 1 - 0.9 * Math.exp((-2 * height) / radiusMeters);

  // Past its core a free jet slows as it takes in the air round it
  const core = CORE_WIDTHS * JET_START * radiusMeters;
  const reached = Math.min(core / Math.max(height, 1e-3), 1);

  // Flying along leans the wake back: what strikes is its share straight down
  const leaned = wake > 0 ? airspeedMetersPerSecond / wake : 0;
  const upright = 1 / Math.sqrt(1 + leaned * leaned);

  return {
    radiusMeters,
    heightMeters: height,
    inducedMetersPerSecond: induced,
    peakMetersPerSecond: wake * slowed * reached * upright * upright,
    aftMeters: Math.min(leaned * height, 8 * radiusMeters),
  };
};

/**
 * The wall jet's peak speed at a distance from where the wake strikes.
 * @param flow The outwash
 * @param distanceMeters How far out
 * @returns Metres per second
 * @hot
 * @example
 * ```tsx
 * import { outwash, wallJetSpeed } from "@aeronautic/rotor/physics";
 *
 * const flow = outwash({
 *   thrustNewtons: 78_450,
 *   radiusMeters: 8.18,
 *   heightMeters: 10,
 *   densityKilogramsPerCubicMeter: 1.225,
 * });
 *
 * console.log(wallJetSpeed(flow, 30));
 * ```
 */
export const wallJetSpeed = (flow: Outwash, distanceMeters: number): number => {
  const start = JET_START * flow.radiusMeters;

  // Turned outward under the disc, from still air at its middle
  return distanceMeters < start
    ? (flow.peakMetersPerSecond * distanceMeters) / start
    : flow.peakMetersPerSecond * (start / distanceMeters) ** DECAY_EXPONENT;
};

/**
 * How high the wall jet still runs at half its peak speed.
 * @param flow The outwash
 * @param distanceMeters How far out
 * @returns Metres
 * @hot
 * @example
 * ```tsx
 * import { outwash, wallJetHeight } from "@aeronautic/rotor/physics";
 *
 * const flow = outwash({
 *   thrustNewtons: 78_450,
 *   radiusMeters: 8.18,
 *   heightMeters: 10,
 *   densityKilogramsPerCubicMeter: 1.225,
 * });
 *
 * console.log(wallJetHeight(flow, 30));
 * ```
 */
export const wallJetHeight = (
  flow: Outwash,
  distanceMeters: number,
): number => {
  const start = JET_START * flow.radiusMeters;

  return (
    START_HEIGHT *
    flow.radiusMeters *
    Math.max(distanceMeters / start, 1) ** GROWTH_EXPONENT
  );
};

/**
 * The friction velocity the outwash rubs the ground with: what lifts it.
 * @param flow The outwash
 * @param distanceMeters How far from where the wake strikes
 * @returns Metres per second
 * @hot
 * @example
 * ```tsx
 * import { frictionVelocity, outwash } from "@aeronautic/rotor/physics";
 *
 * const flow = outwash({
 *   thrustNewtons: 78_450,
 *   radiusMeters: 8.18,
 *   heightMeters: 10,
 *   densityKilogramsPerCubicMeter: 1.225,
 * });
 *
 * console.log(frictionVelocity(flow, 12));
 * ```
 */
export const frictionVelocity = (
  flow: Outwash,
  distanceMeters: number,
): number => FRICTION_SHARE * wallJetSpeed(flow, distanceMeters);

/**
 * The air the wall jet draws in and carries up at a point, straight up: what
 * keeps as much air coming in as running out.
 * @hot
 */
const jetRise = (
  flow: Outwash,
  distance: number,
  above: number,
  outward: number,
): number => {
  const start = JET_START * flow.radiusMeters;
  const height = wallJetHeight(flow, distance);
  const held = (Math.tanh(PROFILE * above) * height) / PROFILE;
  const speed = wallJetSpeed(flow, distance);
  const isTurning = distance < start;
  const gathers = isTurning ? 2 : GROWTH_EXPONENT - DECAY_EXPONENT + 1;
  const spreads = isTurning ? 0 : GROWTH_EXPONENT;

  return (
    (spreads * outward * above * height - gathers * speed * held) /
    Math.max(distance, 0.1 * flow.radiusMeters)
  );
};

/**
 * The air's velocity at a point round the rotor: down through the disc, out
 * along the ground, and in again from above.
 * @param flow The outwash
 * @param point From the ground under the hub, y up, along +x where the wake
 *   leans, metres
 * @param target Where to write it, metres per second
 * @returns `target`
 * @hot
 * @example
 * ```tsx
 * import { downwashAt, outwash } from "@aeronautic/rotor/physics";
 * import { Vector3 } from "three";
 *
 * const flow = outwash({
 *   thrustNewtons: 78_450,
 *   radiusMeters: 8.18,
 *   heightMeters: 10,
 *   densityKilogramsPerCubicMeter: 1.225,
 * });
 *
 * console.log(downwashAt(flow, new Vector3(15, 1, 0), new Vector3()));
 * ```
 */
export const downwashAt = (
  flow: Outwash,
  point: Vector3,
  target: Vector3,
): Vector3 => {
  const { radiusMeters: radius, heightMeters: hub } = flow;
  const height = Math.max(point.y, 0);

  // Where the leaning wake is at this height
  const lean =
    hub > 0 ? flow.aftMeters * Math.min(Math.max(1 - height / hub, 0), 1) : 0;
  const x = point.x - flow.aftMeters;
  const distance = Math.sqrt(x * x + point.z * point.z);
  const above = height / wallJetHeight(flow, distance);
  const profile = 1 / Math.cosh(PROFILE * Math.min(above, 20)) ** 2;
  const outward = wallJetSpeed(flow, distance) * profile;
  const over = distance > 1e-4 ? outward / distance : 0;

  target.set(x * over, jetRise(flow, distance, above, outward), point.z * over);

  // The column under the disc, gone where the wall jet has turned it
  const wakeX = point.x - lean;
  const across = Math.sqrt(wakeX * wakeX + point.z * point.z) / radius;

  if (height < hub && across < 1.2) {
    const inside = 1 / (1 + Math.exp((across - 0.9) * 14));
    const below = (hub - height) / radius;
    const speed =
      flow.inducedMetersPerSecond * (1 + below / Math.sqrt(1 + below * below));

    // It is the air the wall jet draws in, so the faster of the two, not both
    target.y = Math.min(
      target.y,
      -speed * inside * Math.min(height / (0.5 * radius), 1),
    );
  }

  return drawIn(flow, point, target);
};

/**
 * The air drawn to the disc from round it, and its mirror image under the
 * ground, which lets none through.
 * @hot
 */
const drawIn = (flow: Outwash, point: Vector3, target: Vector3): Vector3 => {
  const { radiusMeters: radius, heightMeters: hub } = flow;
  const flux = (flow.inducedMetersPerSecond * radius * radius) / 2;
  const flat = point.x * point.x + point.z * point.z + 0.5 * radius * radius;
  const down = point.y - hub;
  const up = point.y + hub;
  const near = flux / (flat + down * down) ** 1.5;
  const mirrored = flux / (flat + up * up) ** 1.5;

  target.x -= point.x * (near + mirrored);
  target.y -= down * near + up * mirrored;
  target.z -= point.z * (near + mirrored);

  return target;
};
