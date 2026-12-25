import { STANDARD_GRAVITY } from "@aeronautic/core";
import type { Vector3 } from "three";

// A tracer's path, in closed form, so a late frame moves none of them
// See docs/design/gunfire.md

/**
 * Where a round is, some time after it left: slowed by the air in proportion
 * to its speed squared, and falling.
 * @param velocity Its velocity through the air as it left, m/s
 * @param halfSpeedSeconds How long the air takes to halve its speed
 * @param ageSeconds How long since it left
 * @param target Where to write it
 * @returns target: metres from where it left, in the air
 * @hot
 * @internal
 */
export const tracerPath = (
  velocity: Vector3,
  halfSpeedSeconds: number,
  ageSeconds: number,
  target: Vector3,
): Vector3 => {
  const half = Math.max(halfSpeedSeconds, 1e-3);
  const age = Math.max(ageSeconds, 0);

  target.copy(velocity).multiplyScalar(half * Math.log1p(age / half));
  target.y -= 0.5 * STANDARD_GRAVITY * age * age;

  return target;
};
