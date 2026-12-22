import {
  AIR_CP,
  AIR_GAS_CONSTANT,
  LATENT_HEAT,
  mixingRatio,
  saturationPressure,
  VAPOUR_RATIO,
  type MoistAir,
} from "@aeronautic/core";

// What happens to a parcel of air the aircraft drops the pressure on
// See docs/design/wing-vapor.md

/**
 * The lowest pressure ratio the table covers. Under this the flow would have
 * to be at several times the speed of sound locally, which nothing here makes.
 */
export const CONDENSATION_MIN_RATIO = 0.3;

/**
 * Entries in the table, from that ratio to one.
 */
export const CONDENSATION_TEXELS = 128;

// The humidities the table holds besides the day's own, as a share of it
// Air is not uniformly moist: a few per cent either way is enough to break a
// vapour sheet into the patches and wisps footage always shows
/** @internal */
const DEFAULT_HUMIDITY_SPREAD = 0.06;

/**
 * One parcel after its expansion.
 */
export type Condensate = {
  /** Where it settled, in kelvin, the latent heat given back included */
  temperatureKelvin: number;

  /** Liquid water per kilogram of dry air */
  liquid: number;

  /** Liquid water per cubic metre, in kilograms */
  waterKilogramsPerCubicMeter: number;
};

// Close enough to the parcel's temperature to stop, in kelvin
const NEWTON_SETTLED_KELVIN = 1e-9;

/**
 * How fast the saturated mixing ratio climbs with temperature: the Magnus
 * fit's own slope, through the mixing ratio's.
 * @param temperatureKelvin The temperature
 * @param vapourPascals Its saturation pressure
 * @param pressurePascals The parcel's pressure
 * @returns Per kelvin
 */
const mixingRatioSlope = (
  temperatureKelvin: number,
  vapourPascals: number,
  pressurePascals: number,
): number => {
  const over = temperatureKelvin - 273.15 + 243.04;
  const dryPascals = Math.max(pressurePascals - vapourPascals, 1);

  return (
    (VAPOUR_RATIO * pressurePascals * vapourPascals * 17.625 * 243.04) /
    (dryPascals * dryPascals * over * over)
  );
};

/**
 * Expand a parcel of the free air to a lower pressure, and see what condenses.
 * @param pressureRatio The local pressure over the free stream's, at most one
 * @param air The free stream
 * @param humidityScale How much more vapour this parcel carries than the
 *   day's average, one being as much
 * @returns The parcel
 * @example
 * ```tsx
 * import { condensate } from "@aeronautic/wing-vapor/physics";
 * import type { MoistAir } from "@aeronautic/core";
 *
 * declare const air: MoistAir;
 *
 * const result = condensate(0.8, air);
 *
 * console.log(result);
 * ```
 */
export const condensate = (
  pressureRatio: number,
  air: MoistAir,
  humidityScale = 1,
): Condensate => {
  const ratio = Math.min(Math.max(pressureRatio, 1e-3), 1);
  const pressurePascals = air.pressurePascals * ratio;

  // Dry, straight down the adiabat: T p^(-R/cp) is held
  const dryKelvin =
    air.temperatureKelvin * ratio ** (AIR_GAS_CONSTANT / AIR_CP);

  const water = air.mixingRatio * Math.max(humidityScale, 0);

  const saturated = (temperatureKelvin: number) =>
    mixingRatio(saturationPressure(temperatureKelvin), pressurePascals);

  const density = (temperatureKelvin: number) =>
    pressurePascals / (AIR_GAS_CONSTANT * temperatureKelvin);

  if (water <= saturated(dryKelvin)) {
    return {
      temperatureKelvin: dryKelvin,
      liquid: 0,
      waterKilogramsPerCubicMeter: 0,
    };
  }

  // The heat balance rises with T, negative at the dry adiabat and positive at the
  // free stream's temperature, and is convex: Newton's steps from the warm end
  // only fall towards the root, a handful where halving takes forty
  const warmestKelvin = Math.max(air.temperatureKelvin, dryKelvin + 1e-3);
  let temperatureKelvin = warmestKelvin;

  for (let iteration = 0; iteration < 40; iteration++) {
    const vapourPascals = saturationPressure(temperatureKelvin);
    const balance =
      AIR_CP * (temperatureKelvin - dryKelvin) -
      LATENT_HEAT * (water - mixingRatio(vapourPascals, pressurePascals));
    const slope =
      AIR_CP +
      LATENT_HEAT *
        mixingRatioSlope(temperatureKelvin, vapourPascals, pressurePascals);
    const next = Math.min(
      Math.max(temperatureKelvin - balance / slope, dryKelvin),
      warmestKelvin,
    );
    const moved = Math.abs(next - temperatureKelvin);

    temperatureKelvin = next;

    if (moved < NEWTON_SETTLED_KELVIN) break;
  }

  const liquid = Math.max(water - saturated(temperatureKelvin), 0);

  return {
    temperatureKelvin,
    liquid,
    waterKilogramsPerCubicMeter: liquid * density(temperatureKelvin),
  };
};

// The moistest patch of air is held just short of saturation: moister than
// that and the air itself would be a cloud, everywhere, aircraft or not
/** @internal */
const MOISTEST_HUMIDITY = 0.995;

/**
 * How much moister than the day's average its moistest patches are.
 * @param air The free stream
 * @param spread How uneven the moisture is, as a share
 * @returns The humidity scale, never past saturation
 * @internal
 */
export const moistest = (air: MoistAir, spread: number): number =>
  Math.max(
    Math.min(
      1 + Math.max(spread, 0),
      MOISTEST_HUMIDITY / Math.max(air.relativeHumidity, 1e-3),
    ),
    1,
  );

/**
 * The pressure ratio a table entry stands for.
 * @param texel Which entry, 0 to `CONDENSATION_TEXELS - 1`
 * @returns The pressure ratio
 * @internal
 */
const condensationRatioAt = (texel: number): number =>
  CONDENSATION_MIN_RATIO +
  ((1 - CONDENSATION_MIN_RATIO) * texel) / (CONDENSATION_TEXELS - 1);

/**
 * Liquid water against local pressure, for the shader to look up.
 *
 * Four floats an entry, in grams per cubic metre: the drier parcel, the day's
 * own, the moister one, and the temperature drop of the day's parcel, kelvin.
 * Worked out once per day and altitude, never per frame.
 * @param air The free stream
 * @param spread How much drier and moister the outer two channels are
 * @param target Where to write it, `CONDENSATION_TEXELS * 4` floats
 * @returns target
 * @example
 * ```tsx
 * import { condensationTable } from "@aeronautic/wing-vapor/physics";
 * import type { MoistAir } from "@aeronautic/core";
 *
 * declare const air: MoistAir;
 *
 * const result = condensationTable(air);
 *
 * console.log(result);
 * ```
 */
export const condensationTable = (
  air: MoistAir,
  spread = DEFAULT_HUMIDITY_SPREAD,
  target = new Float32Array(CONDENSATION_TEXELS * 4),
): Float32Array => {
  for (let texel = 0; texel < CONDENSATION_TEXELS; texel++) {
    const ratio = condensationRatioAt(texel);
    const day = condensate(ratio, air, 1);

    target[texel * 4] =
      condensate(ratio, air, 1 - spread).waterKilogramsPerCubicMeter * 1000;
    target[texel * 4 + 1] = day.waterKilogramsPerCubicMeter * 1000;
    target[texel * 4 + 2] =
      condensate(ratio, air, moistest(air, spread))
        .waterKilogramsPerCubicMeter * 1000;
    target[texel * 4 + 3] = air.temperatureKelvin - day.temperatureKelvin;
  }

  return target;
};

/**
 * How far one cubic metre of cloud dims light passing through it.
 *
 * Droplets of a micron or more are large against visible light, so each one
 * blocks twice its cross-section, whatever the colour: the extinction
 * paradox. Hence white, and hence no tint to what shows through.
 * @param waterKilogramsPerCubicMeter Liquid water, kilograms per cubic metre
 * @param dropletRadiusMeters The droplets' effective radius
 * @returns The extinction coefficient, per metre
 * @example
 * ```tsx
 * import { cloudExtinction } from "@aeronautic/wing-vapor/physics";
 *
 * const result = cloudExtinction(0.001, 2e-6);
 *
 * console.log(result);
 * ```
 */
export const cloudExtinction = (
  waterKilogramsPerCubicMeter: number,
  dropletRadiusMeters: number,
): number =>
  (3 * waterKilogramsPerCubicMeter) /
  (2 * 1000 * Math.max(dropletRadiusMeters, 1e-8));

/**
 * How far below its dew point a parcel must be expanded to.
 * The pressure ratio at which the free air just saturates, dry adiabatically.
 * @param air The free stream
 * @returns The pressure ratio, or zero if no expansion short of the table's
 *   floor will do it
 * @example
 * ```tsx
 * import { saturationRatio } from "@aeronautic/wing-vapor/physics";
 * import type { MoistAir } from "@aeronautic/core";
 *
 * declare const air: MoistAir;
 *
 * const result = saturationRatio(air);
 *
 * console.log(result);
 * ```
 */
export const saturationRatio = (air: MoistAir): number => {
  let low = CONDENSATION_MIN_RATIO;
  let high = 1;

  if (condensate(low, air).liquid <= 0) {
    return 0;
  }

  for (let iteration = 0; iteration < 40; iteration++) {
    const middle = (low + high) / 2;

    if (condensate(middle, air).liquid > 0) {
      low = middle;
    } else {
      high = middle;
    }
  }

  return low;
};
