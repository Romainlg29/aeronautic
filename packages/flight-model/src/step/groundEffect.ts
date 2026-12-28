import { clamp } from "../regime";
import type { Aircraft } from "../types";
import type { Flow } from "./flow";

/** Slower than this there is no lift for the ground to help, m/s */
const SLOWEST = 10;

/** It is never taken closer than this share of the span */
const CLOSEST = 0.05;
const MOST_RADIANS = 0.15;

/**
 * How much the ground turns the air on to the wing: the wingtips' vortices
 * press on it, and wash the wing down less. The share that is left is
 * Raymer's, by how high the wing is over its span.
 * @param aircraft The aircraft
 * @param flow The air past it
 * @param heightMeters How high its mass is above the ground
 * @param lift What it lifted a step ago, newtons
 * @returns Radians
 * @hot
 * @internal
 */
export const groundTurn = (
  { spanMeters }: Aircraft,
  flow: Flow,
  heightMeters: number,
  lift: number,
): number => {
  const speed = flow.airspeedMetersPerSecond;

  if (speed < SLOWEST || heightMeters > spanMeters * 2) return 0;

  const high = Math.max(heightMeters / spanMeters, CLOSEST);
  const washed = 33 * high * Math.sqrt(high);
  const pressure = (flow.densityKilogramsPerCubicMeter * speed * speed) / 2;
  const downwash = lift / (pressure * Math.PI * spanMeters * spanMeters);
  const lost = (1 - flow.fast) / (1 + washed);

  return clamp(downwash * lost, -MOST_RADIANS, MOST_RADIANS);
};

/**
 * Turn the air past the aircraft, from below it if positive. What it pushes
 * with is then right in the body's axes: the wing feels the same local flow.
 * @param flow The air
 * @param radians How far
 * @hot
 * @internal
 */
export const turnFlow = (flow: Flow, radians: number) => {
  const sine = Math.sin(radians);
  const cosine = Math.cos(radians);
  const { up, aft } = flow;

  flow.up = up * cosine + aft * sine;
  flow.aft = aft * cosine - up * sine;
  flow.angleOfAttackRadians += radians;
};
