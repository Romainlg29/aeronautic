import type { ControlRig } from "./ControlRig";
import {
  clamp,
  type ClipDriveOptions,
  type ControlClip,
  type DriveEntry,
} from "./driveOptions";
import { poseSurface } from "./poseSurface";

type FlightReading = Parameters<ClipDriveOptions["from"]>[0];

/**
 * Where a part no hand holds should be: its rest with no drive, and where it
 * was going with nothing to say.
 * @hot
 */
const drivenTarget = (
  rig: ControlRig,
  index: number,
  values: FlightReading | undefined,
): number => {
  const surface = rig._surfaces[index];
  const driver: DriveEntry | null = rig._driver[index];

  if (!driver) return surface.rest;

  const wanted = values ? driver.options.from(values, surface) : null;

  return wanted === null || Number.isNaN(wanted)
    ? rig._target[index]
    : clamp(wanted, surface.min, surface.max);
};

/** @hot */
const clipTarget = (
  channel: ControlClip,
  values: FlightReading | undefined,
): number => {
  if (channel._manual !== null) return channel._manual;

  const wanted =
    values && channel._drive
      ? channel._drive.options.from(values, channel)
      : null;

  return wanted === null || Number.isNaN(wanted)
    ? channel.target
    : clamp(wanted, 0, 1);
};

/**
 * Work out every target again, from the flight and the hands.
 * @param rig Whose it is
 * @hot
 * @internal
 */
export const retarget = (rig: ControlRig) => {
  const values = rig.source?.values;

  rig._dirty = false;

  for (let index = 0; index < rig._surfaces.length; index++) {
    const manual = rig._manual[index];

    if (manual !== null) rig._target[index] = manual;
    else if (!rig._clipped[index]) {
      rig._target[index] = drivenTarget(rig, index, values);
    }
  }

  for (const channel of rig._channels) {
    channel.target = clipTarget(channel, values);
  }
};

/**
 * Go toward a target, no further than a step.
 * @hot
 */
const toward = (from: number, target: number, reach: number): number => {
  const gap = target - from;

  return Math.abs(gap) <= reach ? target : from + Math.sign(gap) * reach;
};

/**
 * Move every part toward its target.
 * @returns Whether any moved
 * @hot
 */
const moveParts = (rig: ControlRig, deltaSeconds: number): boolean => {
  const { _value: value, _target: target, _surfaces: surfaces } = rig;
  let hasMoved = false;

  for (let index = 0; index < value.length; index++) {
    if (target[index] === value[index]) continue;

    value[index] = toward(
      value[index],
      target[index],
      rig._rate[index] * deltaSeconds,
    );
    poseSurface(surfaces[index], value[index]);
    rig._driver[index]?.options.onMove?.(value[index], surfaces[index]);
    hasMoved = true;
  }

  return hasMoved;
};

/**
 * Scrub one clip toward its target. First driven, it starts from the clip's
 * start, the rest pose.
 * @returns Whether it moved
 * @hot
 */
const scrubClip = (channel: ControlClip, deltaSeconds: number): boolean => {
  const isDriven = channel._manual !== null || channel._drive !== null;
  const isThere = !channel._fresh && channel.position === channel.target;

  if (!isDriven || isThere) return false;

  if (channel._fresh) {
    channel._fresh = false;
    channel.action.enabled = true;
  }

  channel.position = toward(
    channel.position,
    channel.target,
    channel.rate * deltaSeconds,
  );

  // Short of the very end, so a clip played once is not finished
  const { duration } = channel.clip;

  channel.action.time = Math.min(channel.position * duration, duration - 1e-4);
  channel._drive?.options.onMove?.(channel.position, channel);

  return true;
};

/** @hot */
const scrubClips = (rig: ControlRig, deltaSeconds: number): boolean => {
  if (!rig._mixer) return false;

  let hasMoved = false;

  for (const channel of rig._channels) {
    if (scrubClip(channel, deltaSeconds)) hasMoved = true;
  }

  if (hasMoved) rig._mixer.update(0);

  return hasMoved;
};

/**
 * Move every part and clip toward its target.
 * @param rig Whose it is
 * @param deltaSeconds How long the frame was; Infinity jumps
 * @hot
 * @internal
 */
export const step = (rig: ControlRig, deltaSeconds: number) => {
  const hasMovedParts = moveParts(rig, deltaSeconds);
  const hasScrubbed = scrubClips(rig, deltaSeconds);

  if (!hasMovedParts && !hasScrubbed) return;

  const listeners = rig._movedListeners;

  for (let index = 0; index < listeners.length; index++) listeners[index]();
};
