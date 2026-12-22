import { saturationPressure, type MoistAir } from "@aeronautic/core";

// Water at cruise altitude: over ice, and over water far below freezing
// See docs/design/contrails.md

/**
 * Ice's density, kg/m³
 */
export const ICE_DENSITY = 917;

/**
 * Below this, a droplet freezes as soon as it forms, without anything to
 * freeze on: the homogeneous freezing of water, in kelvin
 */
export const HOMOGENEOUS_FREEZING_KELVIN = 235.15;

/**
 * What water vapour's pressure is at saturation over ice.
 * Murphy and Koop's (2005) fit, from 110 K to freezing.
 * @param temperatureKelvin The temperature, in kelvin
 * @returns The saturation vapour pressure, in pascals
 * @example
 * ```tsx
 * import { iceSaturationPressure } from "@aeronautic/contrails/physics";
 *
 * const result = iceSaturationPressure(220);
 *
 * console.log(result);
 * ```
 */
export const iceSaturationPressure = (temperatureKelvin: number): number => {
  const temperature = Math.max(temperatureKelvin, 110);

  return Math.exp(
    9.550426 -
      5723.265 / temperature +
      3.53068 * Math.log(temperature) -
      0.00728332 * temperature,
  );
};

/**
 * What water vapour's pressure is at saturation over liquid water, supercooled
 * far below freezing as the droplets in a young contrail are.
 * Murphy and Koop's (2005) fit, from 123 K to 332 K.
 * @param temperatureKelvin The temperature, in kelvin
 * @returns The saturation vapour pressure, in pascals
 * @example
 * ```tsx
 * import { waterSaturationPressure } from "@aeronautic/contrails/physics";
 *
 * const result = waterSaturationPressure(220);
 *
 * console.log(result);
 * ```
 */
export const waterSaturationPressure = (temperatureKelvin: number): number => {
  const temperature = Math.min(Math.max(temperatureKelvin, 123), 332);
  const ln = Math.log(temperature);

  return Math.exp(
    54.842763 -
      6763.22 / temperature -
      4.21 * ln +
      0.000367 * temperature +
      Math.tanh(0.0415 * (temperature - 218.8)) *
        (53.878 -
          1331.22 / temperature -
          9.44523 * ln +
          0.014025 * temperature),
  );
};

/**
 * How moist the air is over ice: its vapour over what ice would hold.
 * Above one the air is supersaturated over ice, and a contrail that forms in
 * it takes up the excess and lasts.
 * @param air The air, from core's `moistAir`
 * @returns The relative humidity over ice, 1 at saturation
 * @example
 * ```tsx
 * import { iceHumidity } from "@aeronautic/contrails/physics";
 * import type { MoistAir } from "@aeronautic/core";
 *
 * declare const air: MoistAir;
 *
 * console.log(iceHumidity(air) > 1 ? "the trail persists" : "the trail fades");
 * ```
 */
export const iceHumidity = (air: MoistAir): number =>
  air.vapourPascals / iceSaturationPressure(air.temperatureKelvin);

/**
 * The relative humidity over water, as core and a `Flight` take it, that
 * holds a given humidity over ice at a temperature.
 *
 * Weather reports give humidity over water, but contrails are told by the
 * humidity over ice: at -55 °C, air at 100 % over ice is 59 % over water.
 * @param iceHumidity Relative humidity over ice, 1 at saturation
 * @param temperatureKelvin The air's temperature, in kelvin
 * @returns The relative humidity over water, 0 to 1, as core's `moistAir`
 *   reads it
 * @example
 * ```tsx
 * import { humidityOverWater } from "@aeronautic/contrails/physics";
 *
 * const result = humidityOverWater(1.1, 220);
 *
 * console.log(result);
 * ```
 */
export const humidityOverWater = (
  iceHumidity: number,
  temperatureKelvin: number,
): number =>
  Math.min(
    Math.max(
      (iceHumidity * iceSaturationPressure(temperatureKelvin)) /
        saturationPressure(temperatureKelvin),
      0,
    ),
    1,
  );
