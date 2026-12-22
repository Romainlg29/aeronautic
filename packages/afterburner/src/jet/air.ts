import type { AirState } from "../atmosphere";
import {
  clamp,
  PLUME_MAX_COFLOW,
  AIR_MOLAR_MASS,
  PLUME_FAR_SPREAD,
  smoothstep,
  PLUME_SHOCK_DECAYS,
  PLUME_QUENCH_DENSITY,
} from "../plumeProfile";
import type { AfterburnerProfile, AfterburnerParams } from "../types";
import { sootFormation } from "./soot";

/**
 * Where a jet's axis stops being supersonic, against its potential core.
 *
 * Shocks only stand in supersonic flow. Past the core the axis' velocity
 * excess over the air falls as `plumeCentreline` has it, and its temperature
 * excess with it, and the cell train ends where what is left of the jet's
 * speed over the air no longer outruns the sound in the gas there:
 * `(Δu·c)² = γR(T_air + ΔT·c)`, solved for the share c left.
 * @param excessMetersPerSecond The jet's speed over the air's
 * @param jetKelvin The jet's static temperature, once expanded
 * @param ambientKelvin The air's
 * @param gammaR The gas' γ times its gas constant
 * @returns How many potential cores down the axis goes sonic; 0 for a jet
 * that never was supersonic over the air
 * @internal
 */
export const sonicDistance = (
  excessMetersPerSecond: number,
  jetKelvin: number,
  ambientKelvin: number,
  gammaR: number,
): number => {
  const heat = gammaR * (jetKelvin - ambientKelvin);
  const speed = Math.max(excessMetersPerSecond * excessMetersPerSecond, 1);

  const share = clamp(
    (heat + Math.sqrt(heat * heat + 4 * speed * gammaR * ambientKelvin)) /
      (2 * speed),
    0.05,
    1,
  );

  // The share left at x past the core is (1 + (x/x_c)⁴)^-¼
  return Math.max(share ** -4 - 1, 0) ** 0.25;
};

type MixLayerInput = {
  air: AirState;
  profile: AfterburnerProfile;
  velocityMetersPerSecond: number;
  sound: number;
  temperatureKelvin: number;
  params: AfterburnerParams;
  radiusMeters: number;
  mach: number;
};

/**
 * How fast the jet mixes with the air, and how long its core lasts.
 * @internal
 */
export const mixLayer = ({
  air,
  profile,
  velocityMetersPerSecond,
  sound,
  temperatureKelvin,
  params,
  radiusMeters,
  mach,
}: MixLayerInput) => {
  const ambientKelvin = air.temperatureKelvin;
  const airspeed = Math.max(profile.airspeedMetersPerSecond, 0);

  // The convective Mach number of the shear layer: past about a half, the
  // layer's growth is strangled by compressibility (Papamoschou and Roshko)
  const convective =
    Math.max(velocityMetersPerSecond - airspeed, 0) /
    (sound + air.soundMetersPerSecond);

  // And air moving with the jet shears it less: a mixing layer grows as the
  // velocity difference over the sum
  const coflow = clamp(airspeed / velocityMetersPerSecond, 0, PLUME_MAX_COFLOW);
  const shear = (1 - coflow) / (1 + coflow);

  const compressibility =
    0.23 + 0.77 * Math.exp(-3.4 * convective * convective);

  // Jet over ambient density at the same pressure: a hot, light jet mixes out
  // faster, so its core is shorter (Witze)
  const density =
    (ambientKelvin / Math.max(temperatureKelvin, 1)) *
    (params.molarMassGramsPerMole / AIR_MOLAR_MASS);

  const diameterMeters = radiusMeters * 2;

  // Lau's supersonic core correlation, shortened for density
  // Lengthened as much as the mixing layer is slowed by the coflow
  const coreLengthMeters =
    (profile.coreScale *
      diameterMeters *
      (4.2 + 1.1 * mach * mach) *
      clamp(density, 0.01, 10) ** 0.28) /
    shear;

  const spreadFar = profile.spreadScale * PLUME_FAR_SPREAD * shear;
  const spreadNear = spreadFar * compressibility;

  return {
    diameterMeters,
    coreLengthMeters,
    airspeed,
    ambientKelvin,
    spreadFar,
    spreadNear,
  };
};

type ShockTrainInput = {
  mach: number;
  diameterMeters: number;
  pressureRatio: number;
  burner: number;
  breathes: number;
  profile: AfterburnerProfile;
  jetStagnation: number;
  coreLengthMeters: number;
  velocityMetersPerSecond: number;
  airspeed: number;
  temperatureKelvin: number;
  ambientKelvin: number;
  gamma: number;
  gasConstant: number;
};

/**
 * The shock cells: how far apart, how strong, and how far they last.
 * @internal
 */
export const shockTrain = ({
  mach,
  diameterMeters,
  pressureRatio,
  burner,
  breathes,
  profile,
  jetStagnation,
  coreLengthMeters,
  velocityMetersPerSecond,
  airspeed,
  temperatureKelvin,
  ambientKelvin,
  gamma,
  gasConstant,
}: ShockTrainInput) => {
  const supersonic = smoothstep(1, 1.2, mach);

  const shockSpacingMeters =
    1.306 * diameterMeters * Math.sqrt(Math.max(mach * mach - 1, 0.04));

  // How strong the train is: zero for a perfectly expanded jet, saturating
  // for a badly mismatched one, either way round
  const mismatch = 1 - Math.exp(-4 * Math.abs(Math.log(pressureRatio)));

  // A dry jet's train is real but far too cool to glow: the diamonds only
  // show once the burner relights the gas behind each disk
  const diamonds = 1 + (burner - 1) * breathes;

  const strength =
    (profile.shockFloor + (1 - profile.shockFloor) * mismatch) *
    supersonic *
    diamonds;

  // How far the gas swings either side of the jet's temperature through a cell
  // See docs/design/afterburner.md
  const shockHeat = strength * (jetStagnation - 1);

  // The train lasts as long as the supersonic core does, and is all but gone
  // by its end. With no air moving the same way, its speed over the air is
  // all of it
  const sonicMeters =
    coreLengthMeters *
    sonicDistance(
      velocityMetersPerSecond - airspeed,
      temperatureKelvin,
      ambientKelvin,
      gamma * gasConstant,
    );

  const shockLengthMeters =
    (profile.shockPersistence * sonicMeters) / PLUME_SHOCK_DECAYS;

  // A normal shock's density ratio, as much of it as the train is strong
  const normal = ((gamma + 1) * mach * mach) / ((gamma - 1) * mach * mach + 2);

  const compression = 1 + (normal - 1) * strength;

  // An underexpanded jet expands first and meets its first disk most of a cell
  // down; an overexpanded one is shocked nearly at the lip
  const firstDisk = 0.5 + 0.3 * smoothstep(0.9, 1.3, pressureRatio);

  return {
    firstDisk,
    shockSpacingMeters,
    shockHeat,
    shockLengthMeters,
    compression,
  };
};

type BurnInAirInput = {
  profile: AfterburnerProfile;
  ambientKelvin: number;
  air: AirState;
  params: AfterburnerParams;
  burner: number;
  breathes: number;
  exitTemperatureKelvin: number;
};

/**
 * What still burns once the exhaust meets the air, and the soot it leaves.
 * @internal
 */
export const burnInAir = ({
  profile,
  ambientKelvin,
  air,
  params,
  burner,
  breathes,
  exitTemperatureKelvin,
}: BurnInAirInput) => {
  const visibleExcess = Math.max(
    profile.visibleTemperatureKelvin - ambientKelvin,
    1,
  );

  // The fuel left over burns only where there is air enough to burn it in
  const quench =
    (air.density * (1 + PLUME_QUENCH_DENSITY)) /
    (air.density + PLUME_QUENCH_DENSITY);

  const afterburningKelvin =
    Math.max(params.afterburningKelvin * burner, 0) * quench;

  // And soot only burns out where there is oxygen to burn it
  const sootSurvival = 1 + (clamp(params.sootSurvival, 0, 1) - 1) * quench;

  const sootFormed = sootFormation(
    air.pressure,
    air.ram,
    breathes,
    exitTemperatureKelvin,
  );

  return { afterburningKelvin, visibleExcess, sootFormed, sootSurvival };
};
