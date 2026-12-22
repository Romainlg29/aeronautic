import {
  ramPressure,
  reheatShare,
  SEA_LEVEL_KELVIN,
  SEA_LEVEL_PASCALS,
} from "@aeronautic/core";
import type { AircraftEngine, EngineSettings } from "./types";

// What an engine pushes with, from what comes out of it
// See docs/design/flight-model.md

const UNIVERSAL_GAS_CONSTANT = 8314.46;

// Heat for a kilogram of kerosene, and of exhaust per kelvin; the burners lose
// a twentieth
const KEROSENE_JOULES_PER_KILOGRAM = 43.2e6 * 0.95;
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
  grossNewtons: number;

  /** What slowing its air to a stop costs, newtons, along the airstream */
  ramDragNewtons: number;

  /** Kilograms a second through the nozzle, and of fuel (all of a rocket's) */
  massFlowKilogramsPerSecond: number;
  fuelKilogramsPerSecond: number;

  /** How fast the exhaust goes once it is at the air's pressure */
  exhaustMetersPerSecond: number;
};

/**
 * Whether an engine breathes air: one with a dry state cooler than its full
 * power has a burner to light, and a rocket has none.
 * @param settings The engine
 * @returns Whether it is a jet
 * @example
 * ```tsx
 * import { type EngineSettings, breathesAir } from "@aeronautic/flight-model";
 *
 * declare const settings: EngineSettings;
 *
 * console.log(breathesAir(settings) ? "a jet" : "a rocket");
 * ```
 */
export const breathesAir = (settings: EngineSettings): boolean =>
  settings.dryTemperatureKelvin < settings.exitTemperatureKelvin * 0.95;

/** What an engine runs in. */
export type ThrustConditions = {
  /** 0 idle, 1 military power, on to 1.1 at full reheat */
  throttle: number;

  /** The air's own */
  pressurePascals: number;
  temperatureKelvin: number;

  /** How fast it is flying, and at what Mach number */
  airspeedMetersPerSecond: number;
  mach: number;
};

/** The exit at full power, standing at sea level: what the settings say */
const exit = {
  /** γ / (γ - 1), and the exhaust's own gas constant */
  exponent: 0,
  gas: 0,
  areaSquareMeters: 0,

  /** Its total temperature over its own */
  stagnation: 0,
  massFlowKilogramsPerSecond: 0,
  speedMetersPerSecond: 0,
};

/** @hot */
const readExit = (settings: EngineSettings) => {
  const gamma = Math.max(settings.gamma, 1.05);
  const mach = Math.max(settings.exitMach, 0.2);
  const kelvin = settings.exitTemperatureKelvin;
  const designKelvin = settings.designTemperatureKelvin ?? kelvin;

  exit.exponent = gamma / (gamma - 1);
  exit.gas =
    UNIVERSAL_GAS_CONSTANT / Math.max(settings.molarMassGramsPerMole, 1);
  exit.areaSquareMeters = Math.PI * settings.nozzleRadiusMeters ** 2;
  exit.stagnation = 1 + ((gamma - 1) / 2) * mach * mach;
  exit.massFlowKilogramsPerSecond =
    (settings.pressureRatio *
      SEA_LEVEL_PASCALS *
      exit.areaSquareMeters *
      mach *
      Math.sqrt(gamma)) /
    Math.sqrt(exit.gas * designKelvin);
  exit.speedMetersPerSecond = mach * Math.sqrt(gamma * exit.gas * kelvin);
};

/**
 * A rocket's: the same mass through the same throat, so the pressure goes as
 * √T.
 * @hot
 */
const rocketThrust = (
  settings: EngineSettings,
  { throttle, pressurePascals }: ThrustConditions,
  target: Thrust,
) => {
  const exitKelvin = settings.exitTemperatureKelvin;
  const designKelvin = settings.designTemperatureKelvin ?? exitKelvin;
  const exitPascals =
    settings.pressureRatio *
    SEA_LEVEL_PASCALS *
    Math.sqrt(exitKelvin / designKelvin);
  const chamber =
    throttle > 0 ? ROCKET_IDLE + (1 - ROCKET_IDLE) * Math.min(throttle, 1) : 0;
  const massFlow = exit.massFlowKilogramsPerSecond * chamber;
  const gross =
    chamber > 0
      ? massFlow * exit.speedMetersPerSecond +
        (exitPascals * chamber - pressurePascals) * exit.areaSquareMeters
      : 0;

  target.grossNewtons = Math.max(gross, 0);
  target.ramDragNewtons = 0;
  target.massFlowKilogramsPerSecond = massFlow;
  target.fuelKilogramsPerSecond = massFlow;
  target.exhaustMetersPerSecond =
    massFlow > 0 ? target.grossNewtons / massFlow : 0;
};

/**
 * How much the fan squeezes the air. Its work is its temperature rise, and
 * its pressure ratio follows.
 * @hot
 */
const fanPressureRatio = (
  settings: EngineSettings,
  setting: number,
  limited: number,
): number => {
  const built = exit.stagnation ** exit.exponent * settings.pressureRatio;
  const rise = built ** (1 / 3.5) - 1;
  const work = IDLE_WORK + (1 - IDLE_WORK) * setting;

  return (1 + rise * work * limited) ** 3.5;
};

/**
 * How hot the exhaust is, stopped. Dry it follows its inlet's temperature
 * until the turbine's limit; reheat burns to what the settings say.
 * @hot
 */
const exhaustKelvin = (
  settings: EngineSettings,
  setting: number,
  reheat: number,
  theta: number,
): number => {
  const dry =
    settings.dryTemperatureKelvin *
    exit.stagnation *
    (IDLE_HEAT + (1 - IDLE_HEAT) * setting) *
    Math.min(theta, 1);

  return (
    dry + (settings.exitTemperatureKelvin * exit.stagnation - dry) * reheat
  );
};

/** @hot */
const jetThrust = (
  settings: EngineSettings,
  conditions: ThrustConditions,
  target: Thrust,
) => {
  const { throttle, pressurePascals, temperatureKelvin, mach } = conditions;
  const setting = Math.min(Math.max(throttle, 0), 1);

  // The inlet's total temperature and pressure over sea level's
  const ram = 1 + 0.2 * mach * mach;
  const theta = (temperatureKelvin / SEA_LEVEL_KELVIN) * ram;
  const recovered = ramPressure(mach);
  const delta = (pressurePascals / SEA_LEVEL_PASCALS) * recovered;

  // The turbine's limit: past it the work per kilogram falls as the air warms
  const limited = Math.min(1 / theta, 1);
  const squeezed = fanPressureRatio(settings, setting, limited);
  const massFlow =
    ((exit.massFlowKilogramsPerSecond * delta) / Math.sqrt(theta)) *
    Math.sqrt(limited) *
    (IDLE_FLOW + (1 - IDLE_FLOW) * setting);
  const totalKelvin = exhaustKelvin(
    settings,
    setting,
    reheatShare(throttle),
    theta,
  );

  // Expanded all the way, as a variable nozzle nearly does
  const overAmbient = Math.max(squeezed * recovered, 1);
  const exhaust = Math.sqrt(
    2 *
      exit.exponent *
      exit.gas *
      totalKelvin *
      (1 - overAmbient ** (-1 / exit.exponent)),
  );

  target.grossNewtons = massFlow * exhaust;
  target.ramDragNewtons = massFlow * conditions.airspeedMetersPerSecond;
  target.massFlowKilogramsPerSecond = massFlow;
  target.fuelKilogramsPerSecond =
    (massFlow *
      EXHAUST_CP *
      Math.max(totalKelvin - temperatureKelvin * ram, 0)) /
    KEROSENE_JOULES_PER_KILOGRAM;
  target.exhaustMetersPerSecond = exhaust;
};

/**
 * An engine's thrust, before any rating scales it.
 * @param settings The engine
 * @param breathes Whether it is a jet
 * @param conditions Its throttle and the air it runs in
 * @param target Written, and returned
 * @returns What it is doing
 * @hot
 * @internal
 */
export const settingsThrust = (
  settings: EngineSettings,
  breathes: boolean,
  conditions: ThrustConditions,
  target: Thrust,
): Thrust => {
  readExit(settings);

  if (breathes) jetThrust(settings, conditions, target);
  else rocketThrust(settings, conditions, target);

  return target;
};

/**
 * A blank to write a thrust into.
 * @returns Nothing pushing
 * @example
 * ```tsx
 * import { noThrust } from "@aeronautic/flight-model";
 *
 * const thrust = noThrust();
 *
 * console.log(thrust.grossNewtons);
 * ```
 */
export const noThrust = (): Thrust => ({
  grossNewtons: 0,
  ramDragNewtons: 0,
  massFlowKilogramsPerSecond: 0,
  fuelKilogramsPerSecond: 0,
  exhaustMetersPerSecond: 0,
});

/**
 * An aircraft's engine's thrust, met to its rating.
 * @param engine The engine
 * @param conditions Its throttle and the air it runs in
 * @param target Written, and returned
 * @returns What it is doing
 * @hot
 * @example
 * ```tsx
 * import { type Aircraft, engineThrust } from "@aeronautic/flight-model";
 *
 * declare const aircraft: Aircraft;
 *
 * const thrust = engineThrust(aircraft.engines[0], {
 *   throttle: 1,
 *   pressurePascals: 101_325,
 *   temperatureKelvin: 288.15,
 *   airspeedMetersPerSecond: 0,
 *   mach: 0,
 * });
 *
 * console.log(thrust.grossNewtons);
 * ```
 */
export const engineThrust = (
  engine: AircraftEngine,
  conditions: ThrustConditions,
  target: Thrust = noThrust(),
): Thrust => {
  settingsThrust(engine.settings, engine.breathes, conditions, target);

  // A bigger or smaller engine of the same kind: every flow alike
  const scale =
    engine.dryScale +
    (engine.reheatScale - engine.dryScale) *
      (engine.breathes ? reheatShare(conditions.throttle) : 1);

  target.grossNewtons *= scale;
  target.ramDragNewtons *= scale;
  target.massFlowKilogramsPerSecond *= scale;
  target.fuelKilogramsPerSecond *= scale;

  return target;
};
