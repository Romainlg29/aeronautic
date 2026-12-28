import { Vector3 } from "three";
import type { Gunfire } from "./Gunfire";
import { tracerPath } from "./tracer";

const from = new Vector3();
const to = new Vector3();

/**
 * Ask the app about each tracer's way through this frame, and end the ones that
 * hit something.
 * @param gunfire Whose they are
 * @hot
 * @internal
 */
export const stopTracers = (gunfire: Gunfire) => {
  const { stopTracer, _tracers: tracers, _timer: timer } = gunfire;

  if (!stopTracer || !(timer.deltaSeconds > 0)) return;

  const { tracerHalfSpeedSeconds } = gunfire._values;

  for (let index = tracers.count - 1; index >= 0; index--) {
    const { bornSeconds, velocity, from: left } = tracers.items[index];
    const age = timer.timeSeconds - bornSeconds;

    // Both ends in the air as it is now, so no stretch of it is missed
    tracerPath(velocity, tracerHalfSpeedSeconds, age - timer.deltaSeconds, from)
      .add(left)
      .add(gunfire._drift)
      .add(gunfire._origin);
    tracerPath(velocity, tracerHalfSpeedSeconds, age, to)
      .add(left)
      .add(gunfire._drift)
      .add(gunfire._origin);

    if (stopTracer(from, to)) tracers.release(index);
  }
};
