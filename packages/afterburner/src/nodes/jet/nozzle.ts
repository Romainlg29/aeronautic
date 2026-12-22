import type { FloatNode } from "@aeronautic/core";
import {
  clamp,
  min,
  smoothstep,
  max,
  select,
  float,
  mix,
  pow,
  sqrt,
} from "three/tsl";
import {
  AFTERBURNER_MAX_THROTTLE,
  PLUME_LIGHT_OFF,
  PLUME_MIN_REHEAT,
  PLUME_NOZZLE_MAX_MACH,
} from "../../plumeProfile";
import type { PlumeEngineNodes, PlumeProfileNodes } from "../plumeTypes";

/**
 * How hard the engine runs, its burner and what its exhaust is at.
 * @internal
 */
export const runEngine = (
  engine: PlumeEngineNodes,
  profile: PlumeProfileNodes,
) => {
  const travel = clamp(engine.throttle, 0, AFTERBURNER_MAX_THROTTLE);

  // The dry engine is at its hardest by the detent, and reheat adds to that
  const throttle = min(travel, 1);

  const threshold = profile.burnerThreshold;

  // The first zone lights just past the threshold, the rest stage in
  const lit = smoothstep(threshold, threshold.add(PLUME_LIGHT_OFF), travel);

  const staged = smoothstep(
    threshold,
    max(threshold.add(PLUME_LIGHT_OFF), AFTERBURNER_MAX_THROTTLE),
    travel,
  );

  // A threshold at or under zero is an engine with no burner, always lit
  const burner = select(
    threshold.lessThanEqual(0),
    float(1),
    lit.mul(mix(float(PLUME_MIN_REHEAT), float(1), staged)),
  );

  // A turbine runs hotter the harder it is pushed
  const ambientKelvin = profile.air.temperatureKelvin;

  const dryTemperature = mix(
    ambientKelvin,
    engine.dryTemperature,
    mix(profile.idleTemperature, float(1), throttle),
  );

  const exitTemperature = mix(dryTemperature, engine.exitTemperature, burner);

  // Only an engine with a dry state breathes air, and only its core has any
  const breathes = smoothstep(
    0,
    0.2,
    float(1).sub(engine.dryTemperature.div(max(engine.exitTemperature, 1))),
  );

  return { breathes, throttle, exitTemperature, burner };
};

type NozzleFlowInput = {
  profile: PlumeProfileNodes;
  breathes: FloatNode;
  engine: PlumeEngineNodes;
  throttle: FloatNode;
  exitTemperature: FloatNode;
};

/**
 * The flow at the lip, isentropic from the exit plane to ambient.
 * @internal
 */
export const nozzleFlow = ({
  profile,
  breathes,
  engine,
  throttle,
  exitTemperature,
}: NozzleFlowInput) => {
  const air = profile.air;

  // A rocket's exit pressure is its chamber's, so its ratio climbs as the air
  // thins. A jet's follows its inlet, which sees the ambient times the ram
  const ambientScale = mix(
    float(1).div(max(air.pressure, 1e-9)),
    air.ram,
    breathes,
  );

  const builtRatio = max(
    engine.pressureRatio
      .mul(mix(profile.idlePressure, float(1), throttle))
      .mul(ambientScale),
    0.05,
  );

  const gamma = max(engine.gamma, 1.05);
  const k = gamma.sub(1).mul(0.5);
  const exponent = gamma.div(gamma.sub(1));

  const exitMach = max(engine.exitMach, 0.2);
  const exitStagnation = k.mul(exitMach).mul(exitMach).add(1);

  // Isentropic from the exit plane to ambient: stagnation pressure is kept
  const totalOverAmbient = pow(exitStagnation, exponent).mul(builtRatio);

  // A jet's nozzle opens up with the ram, up to as wide as it goes
  const widest = k.mul(PLUME_NOZZLE_MAX_MACH * PLUME_NOZZLE_MAX_MACH).add(1);

  const lipStagnation = max(
    min(
      exitStagnation.mul(pow(max(air.ram, 1), breathes.div(exponent))),
      widest,
    ),
    exitStagnation,
  );

  const lipTemperature = exitTemperature.mul(exitStagnation).div(lipStagnation);

  // What the gas still has to expand by once it is out
  const pressureRatio = max(
    totalOverAmbient.div(pow(lipStagnation, exponent)),
    0.05,
  );

  return {
    totalOverAmbient,
    exponent,
    k,
    exitStagnation,
    exitMach,
    gamma,
    air,
    pressureRatio,
    lipTemperature,
  };
};

type ExpandJetInput = {
  totalOverAmbient: FloatNode;
  exponent: FloatNode;
  k: FloatNode;
  exitTemperature: FloatNode;
  exitStagnation: FloatNode;
  exitMach: FloatNode;
  gamma: FloatNode;
  engine: PlumeEngineNodes;
};

/**
 * The jet once it has expanded to the air's pressure, by continuity.
 * @internal
 */
export const expandJet = ({
  totalOverAmbient,
  exponent,
  k,
  exitTemperature,
  exitStagnation,
  exitMach,
  gamma,
  engine,
}: ExpandJetInput) => {
  const mach = max(
    sqrt(max(pow(totalOverAmbient, float(1).div(exponent)).sub(1), 0).div(k)),
    0.2,
  );

  const jetStagnation = k.mul(mach).mul(mach).add(1);

  const temperature = exitTemperature.mul(exitStagnation).div(jetStagnation);

  // And by continuity, how much wider or narrower it is once expanded
  const area = exitMach
    .div(mach)
    .mul(
      pow(
        jetStagnation.div(exitStagnation),
        gamma.add(1).div(gamma.sub(1).mul(2)),
      ),
    );

  const expanded = clamp(area, 0.25, 36);

  const radius = engine.nozzleRadius.mul(sqrt(expanded));

  const gasConstant = float(8314.46).div(max(engine.molarMass, 1));

  const sound = sqrt(gamma.mul(gasConstant).mul(temperature));
  const velocity = mach.mul(sound);

  // Continuity: the same mass through a wider, faster jet
  const exitVelocity = exitMach.mul(
    sqrt(gamma.mul(gasConstant).mul(exitTemperature)),
  );

  const thinning = exitVelocity.div(max(expanded.mul(velocity), 1e-3));

  return {
    velocity,
    sound,
    temperature,
    radius,
    mach,
    jetStagnation,
    gasConstant,
    thinning,
  };
};
