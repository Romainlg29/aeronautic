import {
  AIR_GAMMA,
  reheatShare,
  SEA_LEVEL_KELVIN,
  SEA_LEVEL_PASCALS,
} from "@aeronautic/core";
import type { EngineSoundParams } from "./engine";

// What comes out of an engine at one throttle setting, and how its fan turns
// See docs/design/engine-sound.md

const UNIVERSAL_GAS_CONSTANT = 8314.46;

/** Air's γ / (γ - 1) */
const AIR_EXPONENT = AIR_GAMMA / (AIR_GAMMA - 1);

// At idle: the share of the fan's work, of what the nozzle, wide open, makes
// of it, and of the dry exhaust's temperature
const IDLE_WORK = 0.08;
const IDLE_PUSH = 0.04;
const IDLE_HEAT = 0.55;

/** The least chamber pressure a lit rocket is throttled to, of its full. */
const ROCKET_IDLE = 0.45;

/** The air an engine runs in. */
export type EngineAir = {
  temperatureKelvin: number;
  pressurePascals: number;
  densityKilogramsPerCubicMeter: number;
  soundMetersPerSecond: number;

  /** The flight's Mach number and true airspeed */
  mach: number;
  airspeedMetersPerSecond: number;

  /** The stagnation over static pressure its inlet recovers */
  ram: number;
};

/** What an engine is doing, as far as its sound goes. */
export type EngineRun = {
  /** Whether anything comes out of it */
  isRunning: boolean;

  /** The jet once it is at the air's pressure */
  jetMetersPerSecond: number;
  jetKelvin: number;
  jetKilogramsPerCubicMeter: number;
  jetAreaSquareMeters: number;
  jetMach: number;

  /** The Mach number it leaves the nozzle at */
  exitMach: number;

  massFlowKilogramsPerSecond: number;

  /** Its fan's speed, as a share of full, and what one stage warms the air by */
  fanSpeed: number;
  fanStageRiseKelvin: number;

  /** Its tips' Mach number in the air they meet, and how often a blade passes */
  fanTipMach: number;
  bladeHertz: number;
};

/**
 * Somewhere to write an engine's run.
 * @returns A new one, stopped
 * @example
 * ```tsx
 * import { createEngineRun } from "@aeronautic/engine-sound/physics";
 *
 * console.log(createEngineRun().isRunning); // false
 * ```
 */
export const createEngineRun = (): EngineRun => ({
  isRunning: false,
  jetMetersPerSecond: 0,
  jetKelvin: SEA_LEVEL_KELVIN,
  jetKilogramsPerCubicMeter: 1,
  jetAreaSquareMeters: 0,
  jetMach: 0,
  exitMach: 0,
  massFlowKilogramsPerSecond: 0,
  fanSpeed: 0,
  fanStageRiseKelvin: 0,
  fanTipMach: 0,
  bladeHertz: 0,
});

/** Stagnation over static temperature at a Mach number. @hot */
const heating = (mach: number, gamma: number): number =>
  1 + ((gamma - 1) / 2) * mach * mach;

/** The air meets the fan at about this Mach number at full speed. */
const FAN_INFLOW_MACH = 0.55;

/**
 * How fast the fan's tips meet the air, and its blades each other's place.
 * @hot
 */
const turnFan = (
  params: EngineSoundParams,
  air: EngineAir,
  target: EngineRun,
) => {
  const turnsPerSecond =
    (params.fanRevolutionsPerMinute * target.fanSpeed) / 60;
  const tipMach =
    (Math.PI * params.fanDiameterMeters * turnsPerSecond) /
    air.soundMetersPerSecond;

  target.fanTipMach = Math.sqrt(
    tipMach ** 2 + (FAN_INFLOW_MACH * target.fanSpeed) ** 2,
  );
  target.bladeHertz = params.fanBlades * turnsPerSecond;
};

/**
 * The Mach number a gas reaches expanding to the air's pressure.
 * @hot
 */
const expandedMach = (pressureRatio: number, gamma: number): number =>
  Math.sqrt(
    (2 / (gamma - 1)) * Math.max(pressureRatio ** ((gamma - 1) / gamma) - 1, 0),
  );

/** What drives the jet: its stagnation pressure and temperature. */
const drive = { overAmbient: 1, kelvin: 0 };

/**
 * An air-breathing engine: the fan's work grows with the throttle, its speed
 * as the root of it, and the turbine's limit holds both on a hot day.
 * @hot
 */
const driveFan = (
  params: EngineSoundParams,
  throttle: number,
  air: EngineAir,
  target: EngineRun,
) => {
  const setting = Math.min(throttle, 1);
  const heat = heating(params.exitMach, params.gamma);
  const built =
    params.pressureRatio * heat ** (params.gamma / (params.gamma - 1));
  const inletKelvin = air.temperatureKelvin * heating(air.mach, AIR_GAMMA);
  const limit = Math.min(SEA_LEVEL_KELVIN / inletKelvin, 1);
  const work = (IDLE_WORK + (1 - IDLE_WORK) * setting) * limit;
  const push = (IDLE_PUSH + (1 - IDLE_PUSH) * setting) * limit;
  const full = Math.max(built, 1) ** (1 / AIR_EXPONENT) - 1;
  const rise = full * work;
  const dry =
    params.dryTemperatureKelvin *
    heat *
    (IDLE_HEAT + (1 - IDLE_HEAT) * setting);
  const compressed = inletKelvin * (1 + rise);
  const turbine = Math.max(dry, compressed);
  const burner = Math.max(params.exitTemperatureKelvin * heat, compressed);

  drive.overAmbient = Math.max((1 + full * push) ** AIR_EXPONENT * air.ram, 1);
  drive.kelvin = turbine + (burner - turbine) * reheatShare(throttle);
  target.fanSpeed = Math.sqrt(work);
  target.fanStageRiseKelvin =
    (inletKelvin * rise) / Math.max(params.fanStages, 1);
};

/**
 * A rocket: its chamber's pressure is its own, whatever the air's.
 * @hot
 */
const driveRocket = (
  params: EngineSoundParams,
  throttle: number,
  air: EngineAir,
  target: EngineRun,
) => {
  const heat = heating(params.exitMach, params.gamma);
  const chamber = ROCKET_IDLE + (1 - ROCKET_IDLE) * Math.min(throttle, 1);

  drive.kelvin = params.exitTemperatureKelvin * heat;
  drive.overAmbient =
    (params.pressureRatio *
      heat ** (params.gamma / (params.gamma - 1)) *
      chamber *
      SEA_LEVEL_PASCALS) /
    Math.max(air.pressurePascals, 1);
  target.fanSpeed = 0;
  target.fanStageRiseKelvin = 0;
};

/**
 * How big a rocket's jet is at the air's pressure, by continuity from its bell.
 * @hot
 */
const rocketArea = (params: EngineSoundParams, jetMach: number): number => {
  const { gamma, exitMach, nozzleRadiusMeters } = params;
  const mach = Math.max(jetMach, 0.2);
  const spread =
    (heating(mach, gamma) / heating(exitMach, gamma)) **
    ((gamma + 1) / (2 * (gamma - 1)));

  return (Math.PI * nozzleRadiusMeters ** 2 * exitMach * spread) / mach;
};

/**
 * The air through a jet engine, kilograms a second: its full power's, by the
 * fan's speed and the pressure its inlet is given.
 * @hot
 */
const airflow = (
  params: EngineSoundParams,
  gas: number,
  fanSpeed: number,
  air: EngineAir,
): number => {
  const { gamma, exitMach, exitTemperatureKelvin, nozzleRadiusMeters } = params;
  const fullKilogramsPerSecond =
    (params.pressureRatio *
      SEA_LEVEL_PASCALS *
      Math.PI *
      nozzleRadiusMeters ** 2 *
      exitMach *
      Math.sqrt(gamma)) /
    Math.sqrt(gas * exitTemperatureKelvin);

  return (
    (fullKilogramsPerSecond * fanSpeed * air.pressurePascals * air.ram) /
    SEA_LEVEL_PASCALS
  );
};

/**
 * What an engine does at one throttle setting.
 * @param params The engine
 * @param throttle 0 idle, 1 military power, on to 1.1 at full reheat; below
 * zero it is shut down
 * @param air The air it runs in
 * @param target Where to write it
 * @returns The target
 * @hot
 * @example
 * ```tsx
 * import { Flight } from "@aeronautic/core";
 * import { resolveEngineSound } from "@aeronautic/engine-sound";
 * import { createEngineRun, runEngine } from "@aeronautic/engine-sound/physics";
 *
 * const { values } = new Flight({ altitudeMeters: 3000 });
 * const run = runEngine(resolveEngineSound(), 1.1, values, createEngineRun());
 *
 * console.log(run.jetMetersPerSecond);
 * ```
 */
export const runEngine = (
  params: EngineSoundParams,
  throttle: number,
  air: EngineAir,
  target: EngineRun,
): EngineRun => {
  const isBreathing = params.fanBlades > 0;

  target.isRunning = throttle > 0 || (isBreathing && throttle >= 0);

  if (!target.isRunning) return target;

  if (isBreathing) driveFan(params, throttle, air, target);
  else driveRocket(params, throttle, air, target);

  turnFan(params, air, target);

  const { gamma } = params;
  const gas = UNIVERSAL_GAS_CONSTANT / params.molarMassGramsPerMole;
  const mach = expandedMach(drive.overAmbient, gamma);
  const kelvin = drive.kelvin / heating(mach, gamma);

  target.jetMach = mach;
  target.jetKelvin = kelvin;
  target.jetMetersPerSecond = mach * Math.sqrt(gamma * gas * kelvin);
  target.jetKilogramsPerCubicMeter = air.pressurePascals / (gas * kelvin);

  // A jet's petals keep the exit as far off the air's pressure as it is
  // built; a rocket's bell is fixed
  target.exitMach = isBreathing
    ? expandedMach(drive.overAmbient / params.pressureRatio, gamma)
    : params.exitMach;

  const passed = target.jetKilogramsPerCubicMeter * target.jetMetersPerSecond;

  if (isBreathing) {
    target.massFlowKilogramsPerSecond = airflow(
      params,
      gas,
      target.fanSpeed,
      air,
    );
    target.jetAreaSquareMeters =
      target.massFlowKilogramsPerSecond / Math.max(passed, 1e-3);
  } else {
    target.jetAreaSquareMeters = rocketArea(params, mach);
    target.massFlowKilogramsPerSecond = target.jetAreaSquareMeters * passed;
  }

  return target;
};
