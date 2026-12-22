import type { AfterburnerParams } from "./types";

// What a rocket burns, and how rich it burns it
// See docs/design/afterburner.md

/**
 * A rocket fuel, burnt with liquid oxygen.
 */
export type Fuel = "kerosene" | "methane" | "hydrogen";

/**
 * What a rocket burns, and in what proportion.
 */
export type Propellant = {
  fuel: Fuel;

  /**
   * Oxidiser over fuel, by mass: about 2.4 for kerosene engines, 3.6 for methane,
   * 6 for hydrogen. Below the fuel's stoichiometric ratio the engine runs rich
   */
  mixtureRatio: number;
};

type FuelData = {
  /** The mixture ratio at which every gram of fuel just burns */
  stoichiometric: number;

  /**
   * Soot per metre at an equivalence ratio of two, for an absorption that
   * climbs as the excess over the sooting threshold to the 1.5
   */
  soot: number;

  /** What the leftover fuel adds burning in the air, per share of it unburnt */
  afterburningKelvin: number;
};

const FUELS: Record<Fuel, FuelData> = {
  // RP-1 cracks readily: a kerosene engine run rich is a sooty one
  kerosene: { stoichiometric: 3.4, soot: 7.5, afterburningKelvin: 3100 },

  // Methane has one carbon, and next to no tendency to soot
  methane: { stoichiometric: 4, soot: 3.3, afterburningKelvin: 5000 },

  // And hydrogen none at all
  hydrogen: { stoichiometric: 7.94, soot: 0, afterburningKelvin: 2850 },
};

// Where soot begins to form, as an equivalence ratio: only past an even mix is
// there carbon with no oxygen to take it
const SOOTING_THRESHOLD = 1;

// The chamber's hottest mix, as an equivalence ratio
const HOTTEST = 1.05;

/**
 * How rich a propellant burns.
 * @param propellant The fuel and its mixture ratio
 * @returns Fuel over oxidiser against the stoichiometric: above one is rich
 * @example
 * ```tsx
 * import { equivalenceRatio } from "@aeronautic/afterburner/physics";
 *
 * const result = equivalenceRatio({ fuel: "methane", mixtureRatio: 3.6 });
 *
 * console.log(result);
 * ```
 */
export const equivalenceRatio = (propellant: Propellant): number =>
  FUELS[propellant.fuel].stoichiometric /
  Math.max(propellant.mixtureRatio, 1e-3);

/**
 * The chamber's temperature at one mix, as a share of its hottest.
 * @param equivalence The equivalence ratio
 * @returns 0.4 to 1
 */
const chamberShare = (equivalence: number): number =>
  Math.max(1 - 0.45 * (equivalence - HOTTEST) ** 2, 0.4);

/**
 * The params a propellant sets, from nothing but the fuel and its mix.
 *
 * The exhaust's temperatures are left out, as they hang on the expansion as
 * much as the mix; `propellantParams` scales them from a known engine.
 * @param propellant The fuel and its mixture ratio
 * @returns Soot, how much of it survives, and what the leftover fuel adds
 * @example
 * ```tsx
 * import { propellantEffects } from "@aeronautic/afterburner/physics";
 *
 * const result = propellantEffects({ fuel: "kerosene", mixtureRatio: 2.3 });
 *
 * console.log(result);
 * ```
 */
export const propellantEffects = (
  propellant: Propellant,
): Pick<
  AfterburnerParams,
  "sootPerMeter" | "sootSurvival" | "afterburningKelvin"
> => {
  const fuel = FUELS[propellant.fuel];
  const equivalence = equivalenceRatio(propellant);

  // The share of the fuel the oxygen could not burn
  const unburnt = Math.max(1 - 1 / equivalence, 0);

  const excess = Math.max(equivalence - SOOTING_THRESHOLD, 0);

  return {
    sootPerMeter: fuel.soot * excess ** 1.5,

    // The richer, the less oxygen the mixing layer has left to burn it with
    sootSurvival: Math.min(
      Math.max(0.15 + 1.36 * (equivalence - 1.11), 0),
      0.95,
    ),

    afterburningKelvin: fuel.afterburningKelvin * unburnt,
  };
};

/**
 * The params a propellant sets, against an engine already known to burn it.
 *
 * Each is scaled from the engine's own values by how far the mix has moved,
 * so a preset comes back exactly at its own mix. Without one to scale from,
 * the soot and afterburning come straight from `propellantEffects` and the
 * temperatures are left as they were.
 * @param propellant The fuel and its new mixture ratio
 * @param reference The engine, and what it burns at its own values
 * @returns The params to write over the engine's
 * @example
 * ```tsx
 * import { propellantParams } from "@aeronautic/afterburner/physics";
 *
 * const result = propellantParams({ fuel: "methane", mixtureRatio: 3.6 });
 *
 * console.log(result);
 * ```
 */
export const propellantParams = (
  propellant: Propellant,
  reference?: { params: AfterburnerParams; propellant: Propellant },
): Partial<AfterburnerParams> => {
  const effects = propellantEffects(propellant);

  if (
    reference === undefined ||
    reference.propellant.fuel !== propellant.fuel
  ) {
    return effects;
  }

  const base = propellantEffects(reference.propellant);
  const params = reference.params;

  const ratio = (now: number, then: number, value: number) =>
    then > 1e-6 ? (value * now) / then : now;

  const heat =
    chamberShare(equivalenceRatio(propellant)) /
    chamberShare(equivalenceRatio(reference.propellant));

  return {
    sootPerMeter: ratio(
      effects.sootPerMeter,
      base.sootPerMeter,
      params.sootPerMeter,
    ),
    sootSurvival: Math.min(
      ratio(effects.sootSurvival, base.sootSurvival, params.sootSurvival),
      0.95,
    ),
    afterburningKelvin: ratio(
      effects.afterburningKelvin,
      base.afterburningKelvin,
      params.afterburningKelvin,
    ),
    exitTemperatureKelvin: params.exitTemperatureKelvin * heat,
    dryTemperatureKelvin: params.dryTemperatureKelvin * heat,
  };
};
