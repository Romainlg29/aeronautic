import { Vector3 } from "three";
import type { Gunfire } from "./Gunfire";
import type { Pool, Tracer } from "./shots";
import { tracerPath } from "./tracer";

const from = new Vector3();
const to = new Vector3();

/**
 * Ask the app about each round's way through this frame, and end the ones that
 * hit something.
 * @param gunfire Whose they are
 * @param rounds The tracers, or the rounds between them
 * @hot
 * @internal
 */
export const stopRounds = (gunfire: Gunfire, rounds: Pool<Tracer>) => {
  const { stopRound, _timer: timer } = gunfire;

  if (!stopRound || !(timer.deltaSeconds > 0)) return;

  const { tracerHalfSpeedSeconds } = gunfire._values;

  for (let index = rounds.count - 1; index >= 0; index--) {
    const { bornSeconds, velocity, from: left } = rounds.items[index];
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

    if (stopRound(from, to)) rounds.release(index);
  }
};
