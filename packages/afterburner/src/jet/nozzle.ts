import { clampThrottle } from "@aeronautic/core";
import { atmosphere, type AirState } from "../atmosphere";
import {
  burnerLit,
  dryTemperature,
  smoothstep,
  PLUME_NOZZLE_MAX_MACH,
  clamp,
  UNIVERSAL_GAS_CONSTANT,
} from "../plumeProfile";
import type { AfterburnerProfile, AfterburnerParams } from "../types";

type RunEngineInput = {
  throttle: number;
  profile: AfterburnerProfile;
  params: AfterburnerParams;
};

/**
 * How hard the engine runs, its burner and what its exhaust is at.
 * @internal
 */
export const runEngine = ({ throttle, profile, params }: RunEngineInput) => {
  const travel = clampThrottle(throttle);

  // The dry engine is at its hardest by the detent, and reheat adds to that
  const setting = Math.min(travel, 1);
  const burner = burnerLit(travel, profile);
  const air = atmosphere(profile);

  const dryKelvin = dryTemperature(
    params,
    setting,
    profile,
    air.temperatureKelvin,
  );

  const exitTemperatureKelvin =
    dryKelvin + (params.exitTemperatureKelvin - dryKelvin) * burner;

  // Only an engine with a dry state breathes air
  const breathes = smoothstep(
    0,
    0.2,
    1 - params.dryTemperatureKelvin / Math.max(params.exitTemperatureKelvin, 1),
  );

  return { breathes, air, setting, exitTemperatureKelvin, burner };
};

type NozzleFlowInput = {
  breathes: number;
  air: AirState;
  params: AfterburnerParams;
  profile: AfterburnerProfile;
  setting: number;
  exitTemperatureKelvin: number;
};

/**
 * The flow at the lip, isentropic from the exit plane to ambient.
 * @internal
 */
export const nozzleFlow = ({
  breathes,
  air,
  params,
  profile,
  setting,
  exitTemperatureKelvin,
}: NozzleFlowInput) => {
  const ambientScale = breathes * air.ram + (1 - breathes) / air.pressure;

  const builtRatio = Math.max(
    params.pressureRatio *
      (profile.idlePressure + (1 - profile.idlePressure) * setting) *
      ambientScale,
    0.05,
  );

  const gamma = Math.max(params.gamma, 1.05);
  const k = (gamma - 1) / 2;
  const exponent = gamma / (gamma - 1);

  // Isentropic from the exit plane to ambient pressure: the stagnation
  // pressure is conserved, so the fully expanded Mach number follows from it
  const exitMach = Math.max(params.exitMach, 0.2);
  const exitStagnation = 1 + k * exitMach * exitMach;

  const totalOverAmbient = exitStagnation ** exponent * builtRatio;

  // A jet's nozzle opens up as the ram raises the pressure in its pipe, until it
  // is as wide as it goes. Standing, or a rocket's fixed bell, it is as built
  const widest = 1 + k * PLUME_NOZZLE_MAX_MACH * PLUME_NOZZLE_MAX_MACH;

  const lipStagnation = Math.max(
    Math.min(
      exitStagnation * Math.max(air.ram, 1) ** (breathes / exponent),
      widest,
    ),
    exitStagnation,
  );

  const lipTemperatureKelvin =
    (exitTemperatureKelvin * exitStagnation) / lipStagnation;

  // What the gas still has to expand by once it is out
  const pressureRatio = Math.max(
    totalOverAmbient / lipStagnation ** exponent,
    0.05,
  );

  return {
    totalOverAmbient,
    exponent,
    k,
    exitStagnation,
    exitMach,
    gamma,
    pressureRatio,
    lipTemperatureKelvin,
  };
};

type ExpandJetInput = {
  totalOverAmbient: number;
  exponent: number;
  k: number;
  exitTemperatureKelvin: number;
  exitStagnation: number;
  exitMach: number;
  gamma: number;
  params: AfterburnerParams;
  scale: number;
};

/**
 * The jet once it has expanded to the air's pressure, by continuity.
 * @internal
 */
export const expandJet = ({
  totalOverAmbient,
  exponent,
  k,
  exitTemperatureKelvin,
  exitStagnation,
  exitMach,
  gamma,
  params,
  scale,
}: ExpandJetInput) => {
  const mach = Math.max(
    Math.sqrt(Math.max(totalOverAmbient ** (1 / exponent) - 1, 0) / k),
    0.2,
  );

  const jetStagnation = 1 + k * mach * mach;

  const temperatureKelvin =
    (exitTemperatureKelvin * exitStagnation) / jetStagnation;

  // And by continuity, how much wider or narrower it is once it gets there
  const area =
    (exitMach / mach) *
    (jetStagnation / exitStagnation) ** ((gamma + 1) / (2 * (gamma - 1)));

  // A rocket high up balloons to many times its bell, so the bound is wide
  const expanded = clamp(area, 0.25, 36);

  const radiusMeters = params.nozzleRadiusMeters * scale * Math.sqrt(expanded);

  const gasConstant =
    UNIVERSAL_GAS_CONSTANT / Math.max(params.molarMassGramsPerMole, 1);

  const sound = Math.sqrt(gamma * gasConstant * temperatureKelvin);
  const velocityMetersPerSecond = mach * sound;

  // By continuity the mass through the jet is the mass through the exit, so
  // spread over a wider, faster jet everything in it is that much thinner
  const exitVelocity =
    exitMach * Math.sqrt(gamma * gasConstant * exitTemperatureKelvin);

  const thinning =
    exitVelocity / Math.max(expanded * velocityMetersPerSecond, 1e-3);

  return {
    velocityMetersPerSecond,
    sound,
    temperatureKelvin,
    radiusMeters,
    mach,
    jetStagnation,
    gasConstant,
    thinning,
  };
};
