// The air everything flies through, and the water it carries
// See docs/design/core.md

// g₀M/R*, in kelvin per metre: what the hydrostatic equation integrates over
const HYDROSTATIC = 0.0341632;

/** The standard day's temperature at sea level, kelvin. */
export const SEA_LEVEL_KELVIN = 288.15;

/** The standard day's pressure at sea level, pascals. */
export const SEA_LEVEL_PASCALS = 101_325;

/** Air's ratio of specific heats. */
export const AIR_GAMMA = 1.4;

/** Dry air's gas constant, J/(kg K). */
export const AIR_GAS_CONSTANT = 287.05;

/** Dry air's heat capacity at constant pressure, J/(kg K). */
export const AIR_CP = 1004.6;

/** Water vapour's molar mass over dry air's. */
export const VAPOUR_RATIO = 0.622;

/**
 * The latent heat of condensation near freezing, J/kg. It falls by a few per
 * cent from 0 to 40 °C, less than the rest is known to.
 */
export const LATENT_HEAT = 2.501e6;

// Where each layer starts, in metres, and its lapse rate in kelvin per metre
// Above the last the air is taken as isothermal, which it nearly is to 100 km
const LAYERS: [baseMeters: number, lapseKelvinPerMeter: number][] = [
  [0, -0.0065],
  [11_000, 0],
  [20_000, 0.001],
  [32_000, 0.0028],
  [47_000, 0],
  [51_000, -0.0028],
  [71_000, -0.002],
  [86_000, 0],
];

const CEILING_METERS = 120_000;

/**
 * The air at one altitude, with the water in it.
 */
export type MoistAir = {
  /** In kelvin, the day's offset included */
  temperatureKelvin: number;

  /** In pascals */
  pressurePascals: number;

  /** In kilograms per cubic metre */
  densityKilogramsPerCubicMeter: number;

  /** How fast sound runs in it, metres per second */
  soundMetersPerSecond: number;

  /** The vapour's partial pressure, in pascals */
  vapourPascals: number;

  /** Kilograms of vapour per kilogram of dry air */
  mixingRatio: number;

  /**
   * Where the vapour would start to condense if the air were cooled at this
   * pressure, in kelvin
   */
  dewPointKelvin: number;

  /** The relative humidity it was made with, 0 to 1 */
  relativeHumidity: number;
};

/**
 * The standard atmosphere at one altitude.
 */
export type StandardAir = {
  /** In kelvin */
  temperatureKelvin: number;

  /** In pascals, and as a share of sea level's */
  pressurePascals: number;
  pressure: number;
};

/**
 * The standard atmosphere's temperature and pressure at one altitude.
 * @param altitudeMeters Metres above sea level
 * @returns The standard temperature in kelvin, and the pressure in pascals and
 *   as a share of sea level's
 * @example
 * ```tsx
 * import { standardAtmosphere } from "@aeronautic/core";
 *
 * const { temperatureKelvin, pressurePascals } = standardAtmosphere(11_000);
 *
 * console.log(temperatureKelvin, pressurePascals);
 * ```
 */
export const standardAtmosphere = (altitudeMeters: number): StandardAir => {
  const height = Math.max(0, Math.min(altitudeMeters, CEILING_METERS));

  let temperatureKelvin = SEA_LEVEL_KELVIN;
  let pressure = 1;

  for (let index = 0; index < LAYERS.length; index++) {
    const [base, lapse] = LAYERS[index];
    const top = LAYERS[index + 1]?.[0] ?? Infinity;

    const rise = Math.min(height, top) - base;

    if (rise <= 0) {
      break;
    }

    const nextKelvin = temperatureKelvin + lapse * rise;

    pressure *=
      lapse === 0
        ? Math.exp((-HYDROSTATIC * rise) / temperatureKelvin)
        : (nextKelvin / temperatureKelvin) ** (-HYDROSTATIC / lapse);

    temperatureKelvin = nextKelvin;
  }

  return {
    temperatureKelvin,
    pressurePascals: pressure * SEA_LEVEL_PASCALS,
    pressure,
  };
};

/**
 * How fast sound runs in dry air.
 * @param temperatureKelvin The temperature, in kelvin
 * @returns The speed of sound, in metres per second
 * @example
 * ```tsx
 * import { speedOfSound, standardAtmosphere } from "@aeronautic/core";
 *
 * const mach = 250 / speedOfSound(standardAtmosphere(11_000).temperatureKelvin);
 *
 * console.log(mach);
 * ```
 */
export const speedOfSound = (temperatureKelvin: number): number =>
  Math.sqrt(AIR_GAMMA * AIR_GAS_CONSTANT * Math.max(temperatureKelvin, 1));

/**
 * The stagnation over static pressure an inlet moving through the air
 * recovers: isentropic, less what a supersonic inlet's shocks lose
 * (MIL-E-5007).
 * @param mach The flight Mach number
 * @returns The pressure ratio
 * @example
 * ```tsx
 * import { standardAtmosphere, ramPressure } from "@aeronautic/core";
 *
 * const inletPascals = standardAtmosphere(11_000).pressurePascals * ramPressure(0.85);
 *
 * console.log(inletPascals);
 * ```
 */
export const ramPressure = (mach: number): number => {
  const machNumber = Math.max(mach, 0);
  const recovery = machNumber > 1 ? 1 - 0.075 * (machNumber - 1) ** 1.35 : 1;

  return (
    (1 + ((AIR_GAMMA - 1) / 2) * machNumber * machNumber) **
      (AIR_GAMMA / (AIR_GAMMA - 1)) *
    Math.max(recovery, 0.2)
  );
};

/**
 * What water vapour's pressure is at saturation, over liquid water.
 *
 * Over liquid even below freezing: the droplets a sudden expansion makes are
 * supercooled, and freeze far too slowly to matter in the tenth of a second
 * they live. Alduchov and Eskridge's Magnus fit, good to a few tenths of a per
 * cent from -40 to 50 °C.
 * @param temperatureKelvin The temperature, in kelvin
 * @returns The saturation vapour pressure, in pascals
 * @example
 * ```tsx
 * import { saturationPressure } from "@aeronautic/core";
 *
 * const vapourPascals = 0.6 * saturationPressure(288.15);
 *
 * console.log(vapourPascals);
 * ```
 */
export const saturationPressure = (temperatureKelvin: number): number => {
  const celsius = temperatureKelvin - 273.15;

  return 610.94 * Math.exp((17.625 * celsius) / (celsius + 243.04));
};

/**
 * The temperature at which vapour at one partial pressure saturates.
 * The Magnus fit, inverted.
 * @param vapourPascals The vapour's partial pressure, in pascals
 * @returns The dew point, in kelvin
 * @example
 * ```tsx
 * import { dewPoint, saturationPressure } from "@aeronautic/core";
 *
 * const dewPointKelvin = dewPoint(0.6 * saturationPressure(288.15));
 *
 * console.log(dewPointKelvin);
 * ```
 */
export const dewPoint = (vapourPascals: number): number => {
  const ln = Math.log(Math.max(vapourPascals, 1e-6) / 610.94);

  return 273.15 + (243.04 * ln) / (17.625 - ln);
};

/**
 * How much vapour a kilogram of dry air carries, at one vapour pressure.
 * @param vapourPascals The vapour's partial pressure, in pascals
 * @param pressurePascals The total pressure, in pascals
 * @returns Kilograms of vapour per kilogram of dry air
 * @example
 * ```tsx
 * import { mixingRatio } from "@aeronautic/core";
 *
 * const kilogramsPerKilogram = mixingRatio(1000, 101_325);
 *
 * console.log(kilogramsPerKilogram);
 * ```
 */
export const mixingRatio = (
  vapourPascals: number,
  pressurePascals: number,
): number =>
  (VAPOUR_RATIO * vapourPascals) / Math.max(pressurePascals - vapourPascals, 1);

/**
 * The air at one altitude on one day.
 *
 * The pressure is the standard one at the altitude, and the day's offset warms
 * the air at that pressure, so a hot day is a thinner one. The humidity is
 * relative, as a weather report gives it, so the same 90 % holds far more
 * water on a hot day than on a cold one.
 * @param altitudeMeters Metres above sea level
 * @param relativeHumidity 0 to 1
 * @param temperatureOffsetKelvin How much warmer the day is than the standard one
 * @returns The air
 * @example
 * ```tsx
 * import { moistAir } from "@aeronautic/core";
 *
 * const humidDay = moistAir(500, 0.9, 10);
 *
 * console.log(humidDay);
 * ```
 */
export const moistAir = (
  altitudeMeters: number,
  relativeHumidity: number,
  temperatureOffsetKelvin = 0,
): MoistAir => {
  const standard = standardAtmosphere(altitudeMeters);

  const temperatureKelvin = Math.max(
    standard.temperatureKelvin + temperatureOffsetKelvin,
    150,
  );

  const humidity = Math.min(Math.max(relativeHumidity, 0), 1);

  // Never more than the air's own pressure, however hot the day
  const vapourPascals = Math.min(
    humidity * saturationPressure(temperatureKelvin),
    standard.pressurePascals * 0.5,
  );

  const densityKilogramsPerCubicMeter =
    (standard.pressurePascals - 0.378 * vapourPascals) /
    (AIR_GAS_CONSTANT * temperatureKelvin);

  return {
    temperatureKelvin,
    pressurePascals: standard.pressurePascals,
    densityKilogramsPerCubicMeter,
    soundMetersPerSecond: speedOfSound(temperatureKelvin),
    vapourPascals,
    mixingRatio: mixingRatio(vapourPascals, standard.pressurePascals),
    dewPointKelvin: dewPoint(vapourPascals),
    relativeHumidity: humidity,
  };
};
