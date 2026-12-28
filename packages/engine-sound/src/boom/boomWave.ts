import type { SonicBoom } from "./sonicBoom";

// A sonic boom's pressure, as samples
// See docs/design/engine-sound.md, "The sonic boom"

/** A shock's rise times its strength: 2.5 ms at 60 Pa, as measured. */
const RISE_PASCAL_SECONDS = 0.15;
const LONGEST_RISE_SECONDS = 0.01;

/** A hyperbolic tangent goes from a tenth to nine tenths over this. */
const TANGENT_RISE = 2.197;

/**
 * The pressure a boom makes at a point: up at once, evenly down as far below,
 * and back at once.
 * @param boom The boom
 * @param sampleRate How many samples a second
 * @returns The samples, one being the overpressure
 * @internal
 */
export const createBoomWave = (
  { overpressurePascals, durationSeconds }: SonicBoom,
  sampleRate: number,
): Float32Array<ArrayBuffer> => {
  const rise = Math.min(
    RISE_PASCAL_SECONDS / Math.max(overpressurePascals, 1e-3),
    LONGEST_RISE_SECONDS,
    durationSeconds / 4,
  );
  const width = Math.max(rise, 1 / sampleRate) / TANGENT_RISE;

  // Long enough on both sides for the shocks to be over
  const margin = 5 * width;
  const samples = new Float32Array(
    Math.ceil((durationSeconds + 2 * margin) * sampleRate),
  );

  for (let index = 0; index < samples.length; index++) {
    const seconds = index / sampleRate - margin;
    const front = Math.tanh(seconds / width);
    const rear = Math.tanh((seconds - durationSeconds) / width);

    samples[index] = (0.5 - seconds / durationSeconds) * (front - rear);
  }

  return samples;
};
