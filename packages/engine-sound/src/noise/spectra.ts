// The shapes of the noise, as power per hertz over its peak
// See docs/design/engine-sound.md

/** How strong a noise is per hertz, at a frequency over its peak's. */
export type Spectrum = (ratio: number) => number;

const power = (decibels: number): number => 10 ** (decibels / 10);

/**
 * The large eddies' noise: the one shape every jet's has aft, sharply peaked
 * (Tam, Golebiowski and Seiner 1996).
 * @param ratio The frequency over the peak's
 * @returns Power per hertz, one at the peak
 * @example
 * ```tsx
 * import { largeEddySpectrum } from "@aeronautic/engine-sound/physics";
 *
 * console.log(largeEddySpectrum(1)); // 1
 * ```
 */
export const largeEddySpectrum: Spectrum = (ratio) => {
  const log = Math.log10(ratio);

  if (ratio >= 2.5) return power(5.64174 - 27.7472 * log);

  if (ratio >= 1) {
    return power((1.06617 - 45.2994 * log + 21.40972 * log ** 2) * log);
  }

  if (ratio >= 0.5) return power(-38.19338 * log ** 2 - 16.91175 * log ** 3);

  return power(2.53895 + 18.4 * log);
};

/**
 * The fine eddies' noise: broad, and what is heard ahead and abeam.
 * @param ratio The frequency over the peak's
 * @returns Power per hertz, one at the peak
 * @example
 * ```tsx
 * import { fineEddySpectrum } from "@aeronautic/engine-sound/physics";
 *
 * console.log(fineEddySpectrum(1)); // 1
 * ```
 */
export const fineEddySpectrum: Spectrum = (ratio) => {
  const log = Math.log10(ratio);

  if (ratio >= 30) return power(29.77786 - 38.16739 * log);

  // In logs over ten times the peak, and over 0.15 of it
  const above = log - 1;
  const below = log + Math.log10(20 / 3);

  if (ratio >= 10) {
    return power(
      -11.8 - (27.2523 + 0.8091863 * above + 14.851964 * above ** 2) * above,
    );
  }

  if (ratio >= 1) return power(-(8.1476823 + 3.6523177 * log) * log ** 2);
  if (ratio >= 0.15) return power((-1.0550362 + 4.9774046 * log) * log ** 2);

  if (ratio >= 0.05) {
    return power(
      -3.5 + (11.874876 + 2.1202444 * below + 7.5211814 * below ** 2) * below,
    );
  }

  return power(9.9 + 14.91126 * log);
};

/**
 * The shocks' noise: next to nothing under its peak, then falling slowly
 * (Stone and Montegani 1980).
 * @param ratio The frequency over the peak's
 * @returns Power per hertz, one at the peak
 * @example
 * ```tsx
 * import { shockSpectrum } from "@aeronautic/engine-sound/physics";
 *
 * console.log(shockSpectrum(1)); // 1
 * ```
 */
export const shockSpectrum: Spectrum = (ratio) =>
  ratio < 1 ? ratio ** 4 : ratio ** -2;

/** How wide the fan's hiss is: a log-normal's deviation, as a ratio. */
const HISS_DEVIATION = 2.2;

/**
 * The fan's hiss, a log-normal in third octaves (Heidmann 1975).
 * @param ratio The frequency over the peak's
 * @returns Power per hertz, one at the peak
 * @example
 * ```tsx
 * import { hissSpectrum } from "@aeronautic/engine-sound/physics";
 *
 * console.log(hissSpectrum(1)); // 1
 * ```
 */
export const hissSpectrum: Spectrum = (ratio) =>
  Math.exp(-0.5 * (Math.log(ratio) / Math.log(HISS_DEVIATION)) ** 2) / ratio;

/**
 * Where a spectrum peaks in third octaves, over where it does per hertz: the
 * levels are given in the first, and the shapes in the second.
 * @param spectrum The shape
 * @returns The ratio, one or more
 * @internal
 */
export const bandPeak = (spectrum: Spectrum): number => {
  let best = 1;
  let most = 0;

  for (let ratio = 0.25; ratio < 8; ratio *= 1.01) {
    const band = ratio * spectrum(ratio);

    if (band > most) {
      most = band;
      best = ratio;
    }
  }

  return best;
};
