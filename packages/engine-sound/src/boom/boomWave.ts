import { sampleSignature } from "./boomSignature";
import type { ShapedBoom, SonicBoom } from "./sonicBoom";

// A sonic boom's pressure, as samples
// See docs/design/engine-sound.md, "The sonic boom"

/** A shock's rise times its strength: 2.5 ms at 60 Pa, as measured. */
const RISE_PASCAL_SECONDS = 0.15;
const LONGEST_RISE_SECONDS = 0.01;

/** Twice averaged, a shock goes from a tenth to nine tenths over this. */
const AVERAGED_RISE = 1.106;

/** What is played past the rear shock, over the time between the two. */
const WAKE = 0.5;

/** Samples that a shock rises over: more could not be heard. */
const SAMPLES_A_RISE = 16;

/** The coarsest buffer every browser plays. */
const LEAST_SAMPLE_RATE = 8000;

const riseSeconds = ({ overpressurePascals, durationSeconds }: SonicBoom) =>
  Math.min(
    RISE_PASCAL_SECONDS / Math.max(overpressurePascals, 1e-3),
    LONGEST_RISE_SECONDS,
    durationSeconds / 4,
  );

/**
 * How finely a boom is written out. A faint one's shocks are slow, and the
 * browser fills in between.
 * @param boom The boom
 * @param mostSampleRate What it is played at
 * @returns Samples a second
 * @internal
 */
export const boomSampleRate = (
  boom: SonicBoom,
  mostSampleRate: number,
): number =>
  Math.min(
    Math.max(Math.ceil(SAMPLES_A_RISE / riseSeconds(boom)), LEAST_SAMPLE_RATE),
    mostSampleRate,
  );

/** Each sample becomes the mean of those up to `width` before it. */
const average = (samples: Float32Array, width: number) => {
  const before = new Float32Array(width);
  let slot = 0;
  let sum = 0;

  for (let index = 0; index < samples.length; index++) {
    const sample = samples[index];

    sum += sample - before[slot];
    before[slot] = sample;
    samples[index] = sum / width;
    slot = slot + 1 === width ? 0 : slot + 1;
  }
};

/**
 * The pressure a boom makes at a point, every shock of it, back to the air as
 * it was.
 * @param boom The boom
 * @param sampleRate How many samples a second
 * @returns The samples, one being the overpressure
 * @internal
 */
export const createBoomWave = (
  boom: ShapedBoom,
  sampleRate: number,
): Float32Array<ArrayBuffer> => {
  const { signature, metersPerSecond, durationSeconds } = boom;
  const rise = riseSeconds(boom);
  const width = Math.max(Math.round((rise / AVERAGED_RISE) * sampleRate), 1);
  const step = metersPerSecond / sampleRate;
  const wake = Math.ceil(WAKE * durationSeconds * sampleRate);
  const ahead = signature.frontMeters - signature.firstMeters;
  const length = signature.rearMeters - signature.firstMeters;
  const lead = Math.min(Math.ceil(ahead / step), wake);
  const count = lead + Math.ceil((length - ahead) / step) + wake + 2 * width;
  const from = signature.frontMeters - lead * step;
  const samples = sampleSignature(signature, from, step, count);

  // The wake dies away slowly. It is let go before it is cut
  for (let index = 0; index < count; index++) {
    const fade = Math.min((count - 2 * width - index) / wake, 1);

    samples[index] *= Math.max(fade, 0) / signature.peak;
  }

  average(samples, width);
  average(samples, width);

  return samples;
};
