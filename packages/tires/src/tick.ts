import type { Tires } from "./Tires";
import { rollTire } from "./leavePuffs";

/** @hot */
const stepClock = (tires: Tires) => {
  const now = performance.now();
  const last = tires._lastMilliseconds;

  tires._deltaSeconds = last >= 0 ? ((now - last) / 1000) * tires.timeScale : 0;
  tires._lastMilliseconds = now;
  tires._timeSeconds += tires._deltaSeconds;
};

/**
 * Follow every tire, once a frame however many cameras draw it.
 * @param tires Them
 * @param frame The renderer's count of frames
 * @hot
 * @internal
 */
export const tick = (tires: Tires, frame: number) => {
  if (frame === tires._frameNumber) return;

  tires._frameNumber = frame;
  tires._readAir();
  stepClock(tires);

  const delta = tires._deltaSeconds;
  const wind = tires._air.windMetersPerSecond;

  tires._drift.x += wind[0] * delta;
  tires._drift.y += wind[1] * delta;
  tires._drift.z += wind[2] * delta;

  // Nothing moves in no time, and a speed cannot be told
  if (!(delta > 0)) return;

  let onGround = 0;
  let touchdowns = 0;
  let hydroplanes = false;

  for (const track of tires._tracks) {
    track.follow(tires.group, tires._runway.ground, delta);

    if (!track.isOnGround) continue;

    onGround++;
    if (track.hasTouchedDown) touchdowns++;
    if (rollTire(tires, track)) hydroplanes = true;
  }

  tires._report(onGround, touchdowns, hydroplanes);
};
