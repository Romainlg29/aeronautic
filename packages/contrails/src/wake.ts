import { type Wake, wakeDescent } from "@aeronautic/core";

// Where the exhaust goes: down, with the wake
// See docs/design/contrails.md

/**
 * How long the wake takes to wrap an engine's exhaust round its vortex: the
 * time the vortex turns the flow through a radian, at the engine's distance
 * from its core.
 * @param wake The wake
 * @param distanceMeters How far the exhaust leaves from the core
 * @returns Seconds
 * @example
 * ```tsx
 * import { captureTime } from "@aeronautic/contrails/physics";
 * import type { Wake } from "@aeronautic/core";
 *
 * declare const pair: Wake;
 *
 * const result = captureTime(pair, 8);
 *
 * console.log(result);
 * ```
 */
export const captureTime = (wake: Wake, distanceMeters: number): number =>
  (2 * Math.PI * distanceMeters * distanceMeters) /
  Math.max(wake.circulationSquareMetersPerSecond, 1e-6);

/**
 * The vortex core an engine's exhaust is drawn to, out along the span.
 * @param wake The wake
 * @param z Where the engine is along it, metres
 * @returns The core of its side's vortex. An engine on the centreline is
 *   shared by both cores, and stays between
 * @internal
 */
export const exhaustCore = (wake: Wake, z: number): number =>
  Math.abs(z) < 1e-6 ? 0 : Math.sign(z) * (wake.spacingMeters / 2);

/**
 * How much of the way from its engine to the vortex core the exhaust has
 * still to go.
 * @param settleSeconds Its `captureTime`
 * @param wrappedSeconds How long the wake has wrapped it
 * @returns 1 at the engine, towards 0 at the core
 * @internal
 */
export const unwrappedShare = (
  settleSeconds: number,
  wrappedSeconds: number,
): number =>
  settleSeconds > 1e-6 ? Math.exp(-wrappedSeconds / settleSeconds) : 0;

/**
 * Where an engine's exhaust is, an age after it left, in the frame the
 * aircraft had when it left it: x aft, y up, z out along the left wing, as
 * core's canonical frame has it. Drawn from the engine towards its side's
 * vortex core, and sunk with the wake.
 * @param wake The wake
 * @param engine The exhaust's position in that frame
 * @param ageSeconds Seconds since it left
 * @param target Where to write it, three floats
 * @returns target
 * @example
 * ```tsx
 * import { exhaustOffset } from "@aeronautic/contrails/physics";
 * import type { Wake } from "@aeronautic/core";
 *
 * declare const pair: Wake;
 *
 * const [x, y, z] = exhaustOffset(pair, [0, -1, 6], 10);
 *
 * console.log(x, y, z);
 * ```
 */
export const exhaustOffset = (
  wake: Wake,
  engine: readonly [number, number, number],
  ageSeconds: number,
  target: [number, number, number] = [0, 0, 0],
): [number, number, number] => {
  const [x, y, z] = engine;

  const core = exhaustCore(wake, z);
  const settle = captureTime(wake, Math.abs(z - core));

  // Only while there is a wake to wrap it
  const wrappedSeconds = Math.min(
    Math.max(ageSeconds, 0),
    wake.lifetimeSeconds,
  );
  const left = unwrappedShare(settle, wrappedSeconds);

  target[0] = x;
  target[1] = y - wakeDescent(wake, ageSeconds);
  target[2] = core + (z - core) * left;

  return target;
};
