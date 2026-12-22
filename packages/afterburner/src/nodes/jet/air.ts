import type { FloatNode } from "@aeronautic/core";
import {
  max,
  clamp,
  float,
  exp,
  pow,
  smoothstep,
  sqrt,
  abs,
  log,
  mix,
  min,
} from "three/tsl";
import {
  PLUME_MAX_COFLOW,
  PLUME_FAR_SPREAD,
  PLUME_SHOCK_DECAYS,
  PLUME_QUENCH_DENSITY,
  PLUME_SOOT_PRESSURE_EXPONENT,
  PLUME_SOOT_FLAME_KELVIN,
} from "../../plumeProfile";
import type {
  PlumeAirNodes,
  PlumeProfileNodes,
  PlumeEngineNodes,
} from "../plumeTypes";

type MixLayerInput = {
  air: PlumeAirNodes;
  profile: PlumeProfileNodes;
  velocity: FloatNode;
  sound: FloatNode;
  temperature: FloatNode;
  engine: PlumeEngineNodes;
  radius: FloatNode;
  mach: FloatNode;
};

/**
 * How fast the jet mixes with the air, and how long its core lasts.
 * @internal
 */
export const mixLayer = ({
  air,
  profile,
  velocity,
  sound,
  temperature,
  engine,
  radius,
  mach,
}: MixLayerInput) => {
  const ambient = air.temperatureKelvin;
  const airspeed = max(profile.airspeedMetersPerSecond, 0);

  const convective = max(velocity.sub(airspeed), 0).div(sound.add(air.sound));

  // Air moving with the jet shears it less
  const coflow = clamp(airspeed.div(velocity), 0, PLUME_MAX_COFLOW);
  const shear = float(1).sub(coflow).div(coflow.add(1));

  const compressibility = exp(convective.mul(convective).mul(-3.4))
    .mul(0.77)
    .add(0.23);

  const density = ambient
    .div(max(temperature, 1))
    .mul(engine.molarMass.div(28.97));

  const diameter = radius.mul(2);

  const coreLength = profile.coreScale
    .mul(diameter)
    .mul(mach.mul(mach).mul(1.1).add(4.2))
    .mul(pow(clamp(density, 0.01, 10), 0.28))
    .div(shear);

  const spreadFar = profile.spreadScale.mul(PLUME_FAR_SPREAD).mul(shear);
  const spreadNear = spreadFar.mul(compressibility);

  return { diameter, ambient, airspeed, coreLength, spreadFar, spreadNear };
};

type ShockTrainInput = {
  mach: FloatNode;
  diameter: FloatNode;
  pressureRatio: FloatNode;
  burner: FloatNode;
  breathes: FloatNode;
  profile: PlumeProfileNodes;
  jetStagnation: FloatNode;
  gamma: FloatNode;
  gasConstant: FloatNode;
  temperature: FloatNode;
  ambient: FloatNode;
  velocity: FloatNode;
  airspeed: FloatNode;
  coreLength: FloatNode;
};

/**
 * The shock cells: how far apart, how strong, and how far they last.
 * @internal
 */
export const shockTrain = ({
  mach,
  diameter,
  pressureRatio,
  burner,
  breathes,
  profile,
  jetStagnation,
  gamma,
  gasConstant,
  temperature,
  ambient,
  velocity,
  airspeed,
  coreLength,
}: ShockTrainInput) => {
  const supersonic = smoothstep(1, 1.2, mach);

  const shockSpacing = diameter
    .mul(1.306)
    .mul(sqrt(max(mach.mul(mach).sub(1), 0.04)));

  const mismatch = float(1).sub(exp(abs(log(pressureRatio)).mul(-4)));

  // A dry jet's train is too cool to glow until the burner relights it
  const diamonds = mix(float(1), burner, breathes);

  const strength = mix(profile.shockFloor, float(1), mismatch)
    .mul(supersonic)
    .mul(diamonds);

  // How far the gas swings either side of the jet through a cell, at most up
  // to its stagnation temperature behind a disk
  const shockHeat = strength.mul(jetStagnation.sub(1));

  // The train lasts as long as the supersonic core does: past the core the
  // axis' excess speed and heat fall together, and it ends where the speed
  // left no longer outruns the sound there. Mirrors `sonicDistance`
  const gammaR = gamma.mul(gasConstant);
  const heat = gammaR.mul(temperature.sub(ambient));
  const excess = velocity.sub(airspeed);
  const speed = max(excess.mul(excess), 1);

  const sonicShare = clamp(
    heat
      .add(sqrt(heat.mul(heat).add(speed.mul(gammaR).mul(ambient).mul(4))))
      .div(speed.mul(2)),
    0.05,
    1,
  );

  const sonic = coreLength.mul(pow(max(pow(sonicShare, -4).sub(1), 0), 0.25));

  const shockLength = profile.shockPersistence
    .mul(sonic)
    .div(PLUME_SHOCK_DECAYS);

  // A normal shock's density ratio at the jet's Mach number
  const normal = gamma
    .add(1)
    .mul(mach)
    .mul(mach)
    .div(gamma.sub(1).mul(mach).mul(mach).add(2));

  const compression = mix(float(1), normal, strength);

  const firstDisk = smoothstep(0.9, 1.3, pressureRatio).mul(0.3).add(0.5);

  return { firstDisk, shockSpacing, compression, shockHeat, shockLength };
};

type BurnInAirInput = {
  profile: PlumeProfileNodes;
  ambient: FloatNode;
  air: PlumeAirNodes;
  engine: PlumeEngineNodes;
  burner: FloatNode;
  exitTemperature: FloatNode;
  breathes: FloatNode;
};

/**
 * What still burns once the exhaust meets the air, and the soot it leaves.
 * @internal
 */
export const burnInAir = ({
  profile,
  ambient,
  air,
  engine,
  burner,
  exitTemperature,
  breathes,
}: BurnInAirInput) => {
  const visibleExcess = max(profile.visibleTemperatureKelvin.sub(ambient), 1);

  // The fuel left over burns only where there is air enough to burn it in
  const quench = air.density
    .mul(1 + PLUME_QUENCH_DENSITY)
    .div(air.density.add(PLUME_QUENCH_DENSITY));

  const afterburning = max(engine.afterburning.mul(burner), 0).mul(quench);

  // And soot only burns out where there is oxygen to burn it: high up, what
  // the mixing layer would have burnt away at sea level survives as smoke
  const sootSurvival = mix(float(1), clamp(engine.sootSurvival, 0, 1), quench);

  // A jet's soot falls with the pressure it burns at, a rocket's stays. And a
  // jet's is its burner flame's: none until the exhaust is hot enough to be one
  const sootFormed = mix(
    float(1),
    min(
      pow(max(air.pressure.mul(air.ram), 1e-6), PLUME_SOOT_PRESSURE_EXPONENT),
      3,
    ).mul(smoothstep(...PLUME_SOOT_FLAME_KELVIN, exitTemperature)),
    breathes,
  );

  return { afterburning, visibleExcess, sootFormed, sootSurvival };
};
