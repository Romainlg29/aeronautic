import { saturationPressure, SEA_LEVEL_PASCALS } from "@aeronautic/core";

// What the air takes from a sound on its way, by ISO 9613-1
// See docs/design/engine-sound.md

const REFERENCE_KELVIN = 293.15;

/** The air a sound crosses. */
export type AbsorbingAir = {
  temperatureKelvin: number;
  pressurePascals: number;

  /** 0 to 1 */
  relativeHumidity: number;
};

/**
 * What the air takes from a tone, in decibels a metre: next to nothing from a
 * rumble, a tenth of one from a whistle. Dry air takes more.
 * @param air The air
 * @param hertz The tone
 * @returns Decibels lost per metre
 * @hot
 * @example
 * ```tsx
 * import { Flight } from "@aeronautic/core";
 * import { absorption } from "@aeronautic/engine-sound/physics";
 *
 * const { values } = new Flight();
 *
 * console.log(1000 * absorption(values, 4000)); // over a kilometre
 * ```
 */
export const absorption = (air: AbsorbingAir, hertz: number): number => {
  const pressure = air.pressurePascals / SEA_LEVEL_PASCALS;
  const warmth = air.temperatureKelvin / REFERENCE_KELVIN;

  // Water molecules, in a hundred of air's
  const water =
    (100 * air.relativeHumidity * saturationPressure(air.temperatureKelvin)) /
    air.pressurePascals;

  // Where oxygen's and nitrogen's molecules stop keeping up
  const oxygen =
    pressure * (24 + (40_400 * water * (0.02 + water)) / (0.391 + water));
  const nitrogen =
    pressure *
    warmth ** -0.5 *
    (9 + 280 * water * Math.exp(-4.17 * (warmth ** (-1 / 3) - 1)));
  const squared = hertz * hertz;

  return (
    8.686 *
    squared *
    ((1.84e-11 / pressure) * Math.sqrt(warmth) +
      warmth ** -2.5 *
        ((0.01275 * Math.exp(-2239.1 / air.temperatureKelvin)) /
          (oxygen + squared / oxygen) +
          (0.1068 * Math.exp(-3352 / air.temperatureKelvin)) /
            (nitrogen + squared / nitrogen)))
  );
};

/** What two of the graph's filters take together where they are fitted. */
const FITTED_DECIBELS = 6;

/** A filter's cutoff over the tone it takes 3 dB from, with a Q of a half. */
const CUTOFF_OVER_FITTED = 1.557;

const LOWEST_HERTZ = 40;
const HIGHEST_HERTZ = 20_000;

/**
 * Where to cut two lowpass filters in a row, each with a Q of a half, for them
 * to take what the air does over a distance.
 * @param air The air
 * @param meters How far the sound goes
 * @returns Their cutoff, in hertz
 * @hot
 * @internal
 */
export const absorptionCutoff = (air: AbsorbingAir, meters: number): number => {
  let low = Math.log(LOWEST_HERTZ);
  let high = Math.log(HIGHEST_HERTZ);

  for (let step = 0; step < 12; step++) {
    const middle = (low + high) / 2;

    if (absorption(air, Math.exp(middle)) * meters < FITTED_DECIBELS) {
      low = middle;
    } else high = middle;
  }

  return CUTOFF_OVER_FITTED * Math.exp((low + high) / 2);
};
