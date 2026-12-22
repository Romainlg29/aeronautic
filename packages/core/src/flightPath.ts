import type { Quaternion, Vector3 } from "three";

/** How fast the air comes, and which way in the canonical frame. */
type AirStream = {
  speedMetersPerSecond: number;
  cosAlpha: number;
  sinAlpha: number;
  flowZ: number;
};

/**
 * The aircraft's velocity through the air, in world axes: against the free
 * stream, forward and down from its nose by the angle of attack.
 * @param stream The air it flies through
 * @param attitude How the canonical frame is turned in the world
 * @param target Where to write it
 * @returns The target, metres per second
 * @internal
 * @hot
 */
export const velocityThroughAir = (
  { speedMetersPerSecond, cosAlpha, sinAlpha, flowZ }: AirStream,
  attitude: Quaternion,
  target: Vector3,
): Vector3 =>
  target
    .set(-cosAlpha, -sinAlpha, -flowZ)
    .applyQuaternion(attitude)
    .multiplyScalar(speedMetersPerSecond);

// A slow frame is split into steps this long, and no more than this many
const LONGEST_STEP_SECONDS = 1 / 30;
const MOST_STEPS = 120;

/**
 * How many steps a frame of flight is split into, so a slow one still curves.
 * @param deltaSeconds How long the frame was
 * @returns The steps, one at least
 * @internal
 * @hot
 */
export const flightSteps = (deltaSeconds: number): number =>
  Math.min(
    Math.max(Math.ceil(deltaSeconds / LONGEST_STEP_SECONDS), 1),
    MOST_STEPS,
  );

/**
 * An attitude turned evenly from one to another.
 * @param from The attitude before, or nothing on the first frame
 * @param to The attitude now
 * @param share How far through the turn
 * @param target Where to write it
 * @returns The target
 * @internal
 * @hot
 */
export const attitudeBetween = (
  from: Quaternion | undefined,
  to: Quaternion,
  share: number,
  target: Quaternion,
): Quaternion =>
  from ? target.slerpQuaternions(from, to, share) : target.copy(to);
