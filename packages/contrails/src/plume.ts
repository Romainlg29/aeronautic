import { bisect } from "@aeronautic/core";
import {
  AIR_CP,
  AIR_GAS_CONSTANT,
  mixingRatio,
  VAPOUR_RATIO,
  type MoistAir,
} from "@aeronautic/core";
import {
  HOMOGENEOUS_FREEZING_KELVIN,
  ICE_DENSITY,
  iceSaturationPressure,
  waterSaturationPressure,
} from "./ice";
import type { ContrailFuel } from "./types";

// The exhaust, mixing into the air behind the aircraft
// See docs/design/contrails.md

// Schumann et al.'s dilution, and the ages it was measured over
const DILUTION_AT_1S = 7000;
const DILUTION_EXPONENT = 0.8;

/** The youngest age the measured dilution holds for. */
export const PLUME_MIN_AGE_SECONDS = 0.006;

/** The oldest age the measured dilution holds for. */
export const PLUME_MAX_AGE_SECONDS = 1e4;

// Liquid water's density, for a plume too warm for its droplets to freeze
const WATER_DENSITY = 1000;

// Ice's refractive index, and the middle of the visible spectrum: what the
// crystals' extinction efficiency is worked out at
const ICE_REFRACTIVE_INDEX = 1.31;
const WATER_REFRACTIVE_INDEX = 1.333;
const LIGHT_WAVELENGTH_METERS = 550e-9;

// How finely the formation is looked for, from the first dilution to the last
const FORMATION_STEPS = 256;

/**
 * How much air a kilogram of fuel's exhaust has mixed with, at an age.
 * @param ageSeconds Seconds since it left the engine
 * @returns Kilograms of air per kilogram of fuel
 * @example
 * ```tsx
 * import { dilution } from "@aeronautic/contrails/physics";
 *
 * const result = dilution(2);
 *
 * console.log(result);
 * ```
 */
export const dilution = (ageSeconds: number): number =>
  DILUTION_AT_1S *
  Math.min(
    Math.max(ageSeconds, PLUME_MIN_AGE_SECONDS),
    PLUME_MAX_AGE_SECONDS,
  ) **
    DILUTION_EXPONENT;

/**
 * The age at which the exhaust has mixed with so much air.
 * @param dilutionRatio Kilograms of air per kilogram of fuel
 * @returns Seconds since it left the engine
 * @example
 * ```tsx
 * import { ageAtDilution } from "@aeronautic/contrails/physics";
 *
 * const result = ageAtDilution(1000);
 *
 * console.log(result);
 * ```
 */
export const ageAtDilution = (dilutionRatio: number): number =>
  (Math.max(dilutionRatio, 0) / DILUTION_AT_1S) ** (1 / DILUTION_EXPONENT);

/**
 * The slope of the mixing line, in pascals of vapour per kelvin: how much
 * water the exhaust brings for each degree of heat it brings.
 * @param pressurePascals The air's pressure
 * @param fuel The fuel
 * @param efficiency How much of the fuel's heat pushes the aircraft, 0 to 1
 * @returns The slope, Pa/K
 * @example
 * ```tsx
 * import { CONTRAIL_FUEL } from "@aeronautic/contrails";
 * import { mixingSlope } from "@aeronautic/contrails/physics";
 *
 * const result = mixingSlope(23_800, CONTRAIL_FUEL.kerosene, 0.35);
 *
 * console.log(result);
 * ```
 */
export const mixingSlope = (
  pressurePascals: number,
  fuel: ContrailFuel,
  efficiency: number,
): number =>
  (fuel.waterIndex * AIR_CP * pressurePascals) /
  (VAPOUR_RATIO *
    fuel.heatJoulesPerKilogram *
    Math.max(1 - Math.min(Math.max(efficiency, 0), 0.99), 0.01));

/**
 * What the Schmidt–Appleman criterion says about one day and one engine.
 */
export type ContrailFormation = {
  /** Whether the mixing exhaust passes water saturation: a contrail forms */
  forms: boolean;

  /** The mixing line's slope, Pa/K */
  slopePascalsPerKelvin: number;

  /** Where the saturation curve is as steep as the mixing line, in kelvin */
  tangentKelvin: number;

  /**
   * The warmest the air may be, with the water it carries, for a contrail to
   * form, in kelvin. It forms in air colder than this
   */
  thresholdKelvin: number;
};

/**
 * The Schmidt–Appleman criterion, as Schumann (1996) gives it.
 *
 * The mixing line from the air's own temperature and vapour climbs at
 * `mixingSlope`. A contrail forms if it reaches the saturation curve over
 * water anywhere, and it first nears it where the curve is as steep as it is.
 * @param air The air
 * @param fuel The fuel
 * @param efficiency How much of the fuel's heat pushes the aircraft, 0 to 1
 * @returns Whether it forms, and the threshold
 * @example
 * ```tsx
 * import { CONTRAIL_FUEL } from "@aeronautic/contrails";
 * import { schmidtAppleman } from "@aeronautic/contrails/physics";
 * import type { MoistAir } from "@aeronautic/core";
 *
 * declare const air: MoistAir;
 *
 * const result = schmidtAppleman(air, CONTRAIL_FUEL.kerosene, 0.35);
 *
 * console.log(result);
 * ```
 */
export const schmidtAppleman = (
  air: MoistAir,
  fuel: ContrailFuel,
  efficiency: number,
): ContrailFormation => {
  const slope = mixingSlope(air.pressurePascals, fuel, efficiency);

  // The saturation curve's slope rises with temperature: bisect for the
  // temperature where it matches the mixing line's
  let low = 150;
  let high = 330;

  for (let iteration = 0; iteration < 60; iteration++) {
    const middle = (low + high) / 2;
    const steepness =
      (waterSaturationPressure(middle + 0.01) -
        waterSaturationPressure(middle - 0.01)) /
      0.02;

    if (steepness < slope) {
      low = middle;
    } else {
      high = middle;
    }
  }

  const tangentKelvin = (low + high) / 2;

  // The line through the tangent point at this vapour pressure crosses the
  // air's vapour at the warmest air that still forms one
  const thresholdKelvin =
    tangentKelvin -
    (waterSaturationPressure(tangentKelvin) - air.vapourPascals) / slope;

  return {
    forms: air.temperatureKelvin <= thresholdKelvin,
    slopePascalsPerKelvin: slope,
    tangentKelvin,
    thresholdKelvin,
  };
};

/**
 * The exhaust mixed with so much air: its temperature and its water.
 * @param dilutionRatio Kilograms of air per kilogram of fuel
 * @param air The air it mixes with
 * @param fuel The fuel
 * @param efficiency How much of the fuel's heat pushes the aircraft
 * @returns The mixture's temperature in kelvin, and its water per kilogram
 *   of air
 * @example
 * ```tsx
 * import { CONTRAIL_FUEL } from "@aeronautic/contrails";
 * import { mixture } from "@aeronautic/contrails/physics";
 * import type { MoistAir } from "@aeronautic/core";
 *
 * declare const air: MoistAir;
 *
 * const { temperatureKelvin, water } = mixture(500, air, CONTRAIL_FUEL.kerosene, 0.35);
 *
 * console.log(temperatureKelvin, water);
 * ```
 */
export const mixture = (
  dilutionRatio: number,
  air: MoistAir,
  fuel: ContrailFuel,
  efficiency: number,
): { temperatureKelvin: number; water: number } => {
  const factor = Math.max(dilutionRatio, 1);

  return {
    temperatureKelvin:
      air.temperatureKelvin +
      (fuel.heatJoulesPerKilogram *
        (1 - Math.min(Math.max(efficiency, 0), 0.99))) /
        (AIR_CP * factor),
    water: air.mixingRatio + fuel.waterIndex / factor,
  };
};

/**
 * Where on its way out a plume first reaches water saturation, and whether
 * the droplets it makes there freeze.
 */
export type PlumeFormation = {
  /**
   * The dilution at which droplets form, kilograms of air per kilogram of
   * fuel. Infinity if they never do
   */
  dilution: number;

  /**
   * The dilution at which they freeze: where the plume cools past -38 °C
   * with its droplets still standing, or where they form if it is colder
   * already. Infinity if they evaporate first, and the trail is a wisp of
   * cloud that lasts as long as the plume stays saturated over water
   */
  freezeDilution: number;
};

/**
 * Where along the plume it is first saturated, in even steps of the
 * dilution's logarithm and then between the last dry one and the next.
 * @param isSaturated Whether it is, at a dilution's logarithm
 * @returns The dilution's logarithm, or null if it never is
 */
const firstSaturated = (
  isSaturated: (logDilution: number) => boolean,
): number | null => {
  const first = Math.log(dilution(PLUME_MIN_AGE_SECONDS));
  const last = Math.log(dilution(PLUME_MAX_AGE_SECONDS));
  let before = first;

  for (let step = 0; step <= FORMATION_STEPS; step++) {
    const here = first + ((last - first) * step) / FORMATION_STEPS;

    if (isSaturated(here)) {
      return step === 0 ? here : bisect(before, here, isSaturated);
    }

    before = here;
  }

  return null;
};

/**
 * The dilution the plume cools past homogeneous freezing at.
 * @param formed The dilution droplets form at: no sooner
 * @param air The air
 * @param fuel The fuel
 * @param efficiency How much of the fuel's heat pushes the aircraft
 * @returns It, or Infinity in air too warm to freeze them
 */
const freezingDilution = (
  formed: number,
  air: MoistAir,
  fuel: ContrailFuel,
  efficiency: number,
): number => {
  const below = HOMOGENEOUS_FREEZING_KELVIN - air.temperatureKelvin;
  const heat =
    fuel.heatJoulesPerKilogram * (1 - Math.min(Math.max(efficiency, 0), 0.99));

  return below > 0 ? Math.max(heat / (AIR_CP * below), formed) : Infinity;
};

/**
 * Follow the mixing exhaust out and find where it first reaches water
 * saturation: the same criterion as `schmidtAppleman`, along the plume's
 * own dilution, so the contrail starts as far behind the engine as the
 * exhaust takes to cool that far.
 * @param air The air
 * @param fuel The fuel
 * @param efficiency How much of the fuel's heat pushes the aircraft
 * @returns Where it forms, if it does
 * @example
 * ```tsx
 * import { CONTRAIL_FUEL } from "@aeronautic/contrails";
 * import { plumeFormation } from "@aeronautic/contrails/physics";
 * import type { MoistAir } from "@aeronautic/core";
 *
 * declare const air: MoistAir;
 *
 * const result = plumeFormation(air, CONTRAIL_FUEL.kerosene, 0.35);
 *
 * console.log(result);
 * ```
 */
export const plumeFormation = (
  air: MoistAir,
  fuel: ContrailFuel,
  efficiency: number,
): PlumeFormation => {
  const supersaturation = (dilutionFactor: number) => {
    const { temperatureKelvin, water } = mixture(
      dilutionFactor,
      air,
      fuel,
      efficiency,
    );
    const vapourPascals =
      (air.pressurePascals * water) / (VAPOUR_RATIO + water);

    return vapourPascals - waterSaturationPressure(temperatureKelvin);
  };

  const formed = firstSaturated(
    (logDilution) => supersaturation(Math.exp(logDilution)) >= 0,
  );

  if (formed === null) return { dilution: Infinity, freezeDilution: Infinity };

  const dilutionFactor = Math.exp(formed);
  const freezing = freezingDilution(dilutionFactor, air, fuel, efficiency);

  // Droplets freeze if the plume is still saturated over water there to keep
  // them
  return {
    dilution: dilutionFactor,
    freezeDilution:
      freezing === dilutionFactor || supersaturation(freezing) >= 0
        ? freezing
        : Infinity,
  };
};

/**
 * How well a particle stops light: its extinction cross-section over its
 * geometric one. Van de Hulst's anomalous diffraction, good for the
 * micron-sized, weakly refracting crystals here: two for a particle much
 * larger than the light, towards nothing for one much smaller.
 * @param radiusMeters The particle's radius
 * @param refractiveIndex Its real refractive index
 * @returns The efficiency, about 2 for a large particle
 * @example
 * ```tsx
 * import { extinctionEfficiency } from "@aeronautic/contrails/physics";
 *
 * const result = extinctionEfficiency(1e-6);
 *
 * console.log(result);
 * ```
 */
export const extinctionEfficiency = (
  radiusMeters: number,
  refractiveIndex = ICE_REFRACTIVE_INDEX,
): number => {
  const phase =
    ((4 * Math.PI * Math.max(radiusMeters, 0)) / LIGHT_WAVELENGTH_METERS) *
    (refractiveIndex - 1);

  if (phase < 1e-3) {
    return (phase * phase) / 2;
  }

  return (
    2 -
    (4 / phase) * Math.sin(phase) +
    (4 / (phase * phase)) * (1 - Math.cos(phase))
  );
};

/**
 * One engine's exhaust as it leaves, the same all along the trail it lays
 * while the aircraft flies the same.
 */
export type Emission = {
  /** Fuel burnt per metre flown, kilograms, this engine's own */
  fuelPerMeterKilograms: number;

  /** How much of the fuel's heat pushes the aircraft */
  efficiency: number;

  /** Where its plume forms */
  formation: PlumeFormation;
};

/**
 * A plume at one age.
 */
export type PlumeState = {
  /** Kilograms of air per kilogram of fuel */
  dilution: number;

  /** In kelvin */
  temperatureKelvin: number;

  /** Ice (or water) per kilogram of air in the plume */
  condensate: number;

  /** Ice per metre of trail, kilograms */
  icePerMeterKilograms: number;

  /**
   * The plume's width: the standard deviation of its Gaussian cross-section,
   * in metres
   */
  sigmaMeters: number;

  /** The crystals' mean radius, in metres */
  crystalRadiusMeters: number;

  /**
   * Its extinction cross-section per metre of trail, in metres: the
   * extinction coefficient summed across it. Seen side on through its axis,
   * its optical depth is this over √(2π) σ
   */
  extinctionMeters: number;
};

/**
 * A plume at one age, in the air it is mixing with.
 * @param ageSeconds Seconds since it left the engine
 * @param emission The engine's exhaust when it left
 * @param air The air
 * @param fuel The fuel
 * @returns The plume
 * @example
 * ```tsx
 * import { CONTRAIL_FUEL } from "@aeronautic/contrails";
 * import { type Emission, plumeAt } from "@aeronautic/contrails/physics";
 * import type { MoistAir } from "@aeronautic/core";
 *
 * declare const air: MoistAir;
 * declare const emission: Emission;
 *
 * const result = plumeAt(5, emission, air, CONTRAIL_FUEL.kerosene);
 *
 * console.log(result);
 * ```
 */
export const plumeAt = (
  ageSeconds: number,
  emission: Emission,
  air: MoistAir,
  fuel: ContrailFuel,
): PlumeState => plumeAtDilution(dilution(ageSeconds), emission, air, fuel);

/**
 * A plume mixed with so much air, however long that took it.
 * @param dilutionFactor Kilograms of air per kilogram of fuel
 * @param emission The engine's exhaust when it left
 * @param air The air
 * @param fuel The fuel
 * @returns The plume
 * @internal
 */
export const plumeAtDilution = (
  dilutionFactor: number,
  emission: Emission,
  air: MoistAir,
  fuel: ContrailFuel,
): PlumeState => {
  const { temperatureKelvin, water } = mixture(
    dilutionFactor,
    air,
    fuel,
    emission.efficiency,
  );

  // The mass of plume per metre of trail, and the room it takes
  const airPerMeterKilograms = dilutionFactor * emission.fuelPerMeterKilograms;
  const density = air.pressurePascals / (AIR_GAS_CONSTANT * temperatureKelvin);
  const areaSquareMeters = airPerMeterKilograms / density;
  const sigmaMeters = Math.sqrt(areaSquareMeters / (2 * Math.PI));

  const formation = emission.formation;
  const formed = dilutionFactor >= formation.dilution;
  const frozen = dilutionFactor >= formation.freezeDilution;

  // Once formed, held at saturation over what it is: water, then ice
  const saturated = frozen
    ? iceSaturationPressure(temperatureKelvin)
    : waterSaturationPressure(temperatureKelvin);

  const condensate = formed
    ? Math.max(water - mixingRatio(saturated, air.pressurePascals), 0)
    : 0;

  const iceKilograms = condensate * airPerMeterKilograms;

  // Every soot particle the engine put out holds one crystal, and they share
  // the ice between them
  const crystals = Math.max(fuel.iceIndex, 1) * emission.fuelPerMeterKilograms;
  const particleDensity = frozen ? ICE_DENSITY : WATER_DENSITY;
  const radiusMeters =
    crystals > 0 && iceKilograms > 0
      ? Math.cbrt(
          (3 * iceKilograms) / (4 * Math.PI * particleDensity * crystals),
        )
      : 0;

  const efficiency = extinctionEfficiency(
    radiusMeters,
    frozen ? ICE_REFRACTIVE_INDEX : WATER_REFRACTIVE_INDEX,
  );

  return {
    dilution: dilutionFactor,
    temperatureKelvin,
    condensate,
    icePerMeterKilograms: iceKilograms,
    sigmaMeters,
    crystalRadiusMeters: radiusMeters,
    extinctionMeters:
      crystals * Math.PI * radiusMeters * radiusMeters * efficiency,
  };
};
