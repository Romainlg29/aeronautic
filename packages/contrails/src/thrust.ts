import { SEA_LEVEL_KELVIN, SEA_LEVEL_PASCALS } from "@aeronautic/core";

// How much thrust the engines have left at altitude, and what reheat costs
// See docs/design/contrails.md

/**
 * θ₀ the engine is matched at: the ratio at which the lapse breaks.
 */
export const THROTTLE_RATIO = 1;

/**
 * Which power an engine runs at: `maximum`, with full reheat if it has it,
 * or `military`, the most it makes dry.
 */
export type EnginePower = "maximum" | "military";

// How fast each power's thrust falls once the turbine runs out of temperature
const HOT_LAPSE: Record<EnginePower, number> = { maximum: 3.5, military: 3.8 };

/**
 * The share of its sea-level static thrust an engine has at one power.
 * @param pressurePascals The air's static pressure, Pa
 * @param temperatureKelvin The air's static temperature, K
 * @param mach The flight Mach number
 * @param power Maximum, with reheat, or military, dry. Maximum by default
 * @returns The lapse, 0 to over 1 when ram makes up for the altitude
 * @example
 * ```tsx
 * import { thrustLapse } from "@aeronautic/contrails/physics";
 *
 * const result = thrustLapse(23_800, 217, 0.8);
 *
 * console.log(result);
 * ```
 */
export const thrustLapse = (
  pressurePascals: number,
  temperatureKelvin: number,
  mach: number,
  power: EnginePower = "maximum",
): number => {
  const ram = 1 + 0.2 * Math.max(mach, 0) ** 2;
  const delta0 = (pressurePascals / SEA_LEVEL_PASCALS) * ram ** 3.5;
  const theta0 = (temperatureKelvin / SEA_LEVEL_KELVIN) * ram;

  if (theta0 <= THROTTLE_RATIO) return delta0;

  return Math.max(
    delta0 * (1 - (HOT_LAPSE[power] * (theta0 - THROTTLE_RATIO)) / theta0),
    0,
  );
};

/**
 * How much more fuel each newton costs at full reheat than dry at military
 * power, the same engine at the same flight Mach number.
 * @param mach The flight Mach number
 * @returns The ratio of the two consumptions, about 1.6 to 1.8
 * @example
 * ```tsx
 * import { reheatConsumption } from "@aeronautic/contrails/physics";
 *
 * const result = reheatConsumption(1.4);
 *
 * console.log(result);
 * ```
 */
export const reheatConsumption = (mach: number): number => {
  const speedRatio = Math.max(mach, 0);

  return (1.6 + 0.27 * speedRatio) / (0.9 + 0.3 * speedRatio);
};
