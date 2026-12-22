import {
  ram_pressure,
  reheat_share,
  SEA_LEVEL_K,
  SEA_LEVEL_PA,
} from "@aeronautic/core";
import type { AircraftEngine, EngineSettings } from "./types";

// What an engine pushes with, from what comes out of it
//
// The settings are the plume's: the exit's size, Mach number, pressure and
// temperature, and the gas. Momentum does the rest. A nozzle passes
// ṁ = p A V / (R T) and, expanded to the air's pressure, pushes with ṁ V, so
// whatever changes the exhaust changes the thrust: a rocket's mixture moves its
// temperature, and with the same mass pumped through, its thrust as √T
//
// A rocket's flow is its chamber's, so its thrust is ṁ V plus the exit's
// pressure over the air's, and climbs as the air thins
//
// A jet's flow is what its inlet swallows. At the same corrected speed that
// goes as δ₀/√θ₀, the inlet's total pressure and temperature over sea level's;
// past θ₀ = 1 the turbine is as hot as it may be, so the fan slows and squeezes
// less. Reheat is the same flow, made hotter: the nozzle opens to pass it,
// which is why it is not the exit as drawn that sets the dry thrust. And the
// air came in at the aircraft's speed, whose momentum comes off: ram drag

const UNIVERSAL_GAS_CONSTANT = 8314.46;

// Heat for a kilogram of kerosene, and of exhaust per kelvin; the burners lose
// a twentieth
const KEROSENE_J_KG = 43.2e6 * 0.95;
const EXHAUST_CP = 1150;

// At idle: the share of the full airflow, of the fan's work and of the dry
// exhaust's temperature. About a fifteenth of military thrust, as fighters have
const IDLE_FLOW = 0.35;
const IDLE_WORK = 0.08;
const IDLE_HEAT = 0.55;

// A rocket throttled right down runs at this share of its chamber pressure, as
// the afterburner's rockets do; at nothing it is out
const ROCKET_IDLE = 0.45;

/**
 * What an engine is doing.
 */
export type Thrust = {
  /** What the exhaust pushes with, newtons, along the nozzle */
  grossN: number;

  /** What slowing its air to a stop costs, newtons, along the airstream */
  ramDragN: number;

  /** Kilograms a second through the nozzle, and of fuel (all of a rocket's) */
  massFlowKgPerS: number;
  fuelKgPerS: number;

  /** How fast the exhaust goes once it is at the air's pressure */
  exhaustMPerS: number;
};

/**
 * Whether an engine breathes air: one with a dry state cooler than its full
 * power has a burner to light, and a rocket has none.
 * @param settings The engine
 * @returns Whether it is a jet
 */
export const breathes_air = (settings: EngineSettings): boolean =>
  settings.dryTemperatureK < settings.exitTemperatureK * 0.95;

/**
 * An engine's thrust, before any rating scales it.
 * @param settings The engine
 * @param breathes Whether it is a jet
 * @param throttle 0 idle, 1 military power, on to 1.1 at full reheat
 * @param pressure_pa The air's pressure
 * @param temperature_k And its temperature
 * @param airspeed_m_s How fast it is flying
 * @param mach And at what Mach number
 * @param target Written, and returned
 * @returns What it is doing
 */
export const settings_thrust = (
  settings: EngineSettings,
  breathes: boolean,
  throttle: number,
  pressure_pa: number,
  temperature_k: number,
  airspeed_m_s: number,
  mach: number,
  target: Thrust,
): Thrust => {
  const gamma = Math.max(settings.gamma, 1.05);
  const exponent = gamma / (gamma - 1);
  const gas = UNIVERSAL_GAS_CONSTANT / Math.max(settings.molarMassGPerMol, 1);
  const area_m2 = Math.PI * settings.nozzleRadiusM ** 2;
  const exit_mach = Math.max(settings.exitMach, 0.2);
  const stagnation = 1 + ((gamma - 1) / 2) * exit_mach * exit_mach;

  // The exit at full power, standing at sea level: what the settings describe
  const exit_k = settings.exitTemperatureK;
  const design_k = settings.designTemperatureK ?? exit_k;
  const built_pa = settings.pressureRatio * SEA_LEVEL_PA;
  const flow =
    (built_pa * area_m2 * exit_mach * Math.sqrt(gamma)) /
    Math.sqrt(gas * design_k);

  const exit_m_s = exit_mach * Math.sqrt(gamma * gas * exit_k);

  if (!breathes) {
    // The same mass through the same throat: the pressure goes as √T
    const exit_pa = built_pa * Math.sqrt(exit_k / design_k);
    const chamber =
      throttle > 0
        ? ROCKET_IDLE + (1 - ROCKET_IDLE) * Math.min(throttle, 1)
        : 0;

    const mass_flow = flow * chamber;
    const gross =
      chamber > 0
        ? mass_flow * exit_m_s + (exit_pa * chamber - pressure_pa) * area_m2
        : 0;

    target.grossN = Math.max(gross, 0);
    target.ramDragN = 0;
    target.massFlowKgPerS = mass_flow;
    target.fuelKgPerS = mass_flow;
    target.exhaustMPerS = mass_flow > 0 ? target.grossN / mass_flow : 0;

    return target;
  }

  const setting = Math.min(Math.max(throttle, 0), 1);
  const reheat = reheat_share(throttle);

  const ram = 1 + 0.2 * mach * mach;
  const theta = (temperature_k / SEA_LEVEL_K) * ram;
  const recovered = ram_pressure(mach);
  const delta = (pressure_pa / SEA_LEVEL_PA) * recovered;

  // The turbine's limit: past it the work per kilogram falls as the air warms
  const limited = Math.min(1 / theta, 1);

  // The fan's work is its temperature rise, and its pressure ratio follows
  const built = Math.pow(stagnation, exponent) * settings.pressureRatio;
  const rise = Math.pow(built, 1 / 3.5) - 1;
  const work = IDLE_WORK + (1 - IDLE_WORK) * setting;
  const squeezed = Math.pow(1 + rise * work * limited, 3.5);

  const mass_flow =
    ((flow * delta) / Math.sqrt(theta)) *
    Math.sqrt(limited) *
    (IDLE_FLOW + (1 - IDLE_FLOW) * setting);

  // The dry exhaust follows its inlet's temperature until the limit; reheat
  // burns to what the settings say, whatever came in
  const dry_k =
    settings.dryTemperatureK *
    stagnation *
    (IDLE_HEAT + (1 - IDLE_HEAT) * setting) *
    Math.min(theta, 1);
  const total_k = dry_k + (exit_k * stagnation - dry_k) * reheat;

  // Expanded all the way, as a variable nozzle nearly does
  const over_ambient = Math.max(squeezed * recovered, 1);
  const exhaust = Math.sqrt(
    2 * exponent * gas * total_k * (1 - Math.pow(over_ambient, -1 / exponent)),
  );

  target.grossN = mass_flow * exhaust;
  target.ramDragN = mass_flow * airspeed_m_s;
  target.massFlowKgPerS = mass_flow;
  target.fuelKgPerS =
    (mass_flow * EXHAUST_CP * Math.max(total_k - temperature_k * ram, 0)) /
    KEROSENE_J_KG;
  target.exhaustMPerS = exhaust;

  return target;
};

/**
 * A blank to write a thrust into.
 * @returns Nothing pushing
 */
export const no_thrust = (): Thrust => ({
  grossN: 0,
  ramDragN: 0,
  massFlowKgPerS: 0,
  fuelKgPerS: 0,
  exhaustMPerS: 0,
});

/**
 * An aircraft's engine's thrust, met to its rating.
 * @param engine The engine
 * @param throttle 0 idle, 1 military power, on to 1.1 at full reheat
 * @param pressure_pa The air's pressure
 * @param temperature_k And its temperature
 * @param airspeed_m_s How fast it is flying
 * @param mach And at what Mach number
 * @param target Written, and returned
 * @returns What it is doing
 */
export const engine_thrust = (
  engine: AircraftEngine,
  throttle: number,
  pressure_pa: number,
  temperature_k: number,
  airspeed_m_s: number,
  mach: number,
  target: Thrust = no_thrust(),
): Thrust => {
  settings_thrust(
    engine.settings,
    engine.breathes,
    throttle,
    pressure_pa,
    temperature_k,
    airspeed_m_s,
    mach,
    target,
  );

  // A bigger or smaller engine of the same kind: every flow alike
  const scale =
    engine.dryScale +
    (engine.reheatScale - engine.dryScale) *
      (engine.breathes ? reheat_share(throttle) : 1);

  target.grossN *= scale;
  target.ramDragN *= scale;
  target.massFlowKgPerS *= scale;
  target.fuelKgPerS *= scale;

  return target;
};
