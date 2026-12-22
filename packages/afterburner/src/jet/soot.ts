import {
  PLUME_SOOT_PRESSURE_EXPONENT,
  smoothstep,
  PLUME_SOOT_FLAME_KELVIN,
} from "../plumeProfile";

/**
 * How much soot an engine makes against what it makes at sea level, standing.
 * @param pressure The ambient pressure, as a share of sea level's
 * @param ram How much the inlet raises it
 * @param breathes Whether it breathes air, 0 for a rocket
 * @param exitTemperatureKelvin How hot its exhaust leaves, in kelvin: a jet's
 * soot is its burner flame's, so needs the flame. Left out, it is lit
 * @returns The share
 * @internal
 */
export const sootFormation = (
  pressure: number,
  ram: number,
  breathes: number,
  exitTemperatureKelvin = Infinity,
): number => {
  const pressed = Math.min(
    Math.max(pressure * ram, 0) ** PLUME_SOOT_PRESSURE_EXPONENT,
    3,
  );

  const flame = smoothstep(...PLUME_SOOT_FLAME_KELVIN, exitTemperatureKelvin);

  // A jet's soot follows its burner and the pressure it burns at, a rocket's
  // is its chamber's
  return 1 + (pressed * flame - 1) * breathes;
};
