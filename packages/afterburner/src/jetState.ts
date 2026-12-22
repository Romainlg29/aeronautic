import { mixLayer, shockTrain, burnInAir } from "./jet/air";
import { drawnReach, pipeGlow, writeOuter } from "./jet/extent";
import type { JetState } from "./jet/jetTypes";
import { runEngine, nozzleFlow, expandJet } from "./jet/nozzle";
import type { AfterburnerParams, AfterburnerProfile } from "./types";

type EngineRun = {
  params: AfterburnerParams;
  throttle: number;
  profile: AfterburnerProfile;
  scale: number;
};

/** What the engine makes, and the gas expanded past its lip. */
const leaveNozzle = ({ params, throttle, profile, scale }: EngineRun) => {
  const run = {
    params,
    profile,
    scale,
    ...runEngine({ throttle, profile, params }),
  };
  const lip = { ...run, ...nozzleFlow(run) };

  return { ...lip, ...expandJet(lip) };
};

/**
 * The jet one nozzle makes at one throttle setting.
 * @param params The engine
 * @param throttle How hard it is running: 0 to 1 dry, on to 1.1 in reheat
 * @param profile The air it runs in
 * @param scale How much bigger than its params the engine is drawn
 * @returns The jet
 * @example
 * ```tsx
 * import { jetState } from "@aeronautic/afterburner/physics";
 * import type { AfterburnerParams, AfterburnerProfile } from "@aeronautic/afterburner";
 *
 * declare const params: AfterburnerParams;
 * declare const profile: AfterburnerProfile;
 *
 * const result = jetState(params, 1, profile);
 *
 * console.log(result);
 * ```
 */
export const jetState = (
  params: AfterburnerParams,
  throttle: number,
  profile: AfterburnerProfile,
  scale = 1,
): JetState => {
  const expanded = leaveNozzle({ params, throttle, profile, scale });
  const layer = { ...expanded, ...mixLayer(expanded) };
  const train = { ...layer, ...shockTrain(layer) };
  const burning = { ...train, ...burnInAir(train) };
  const jet = { ...burning, ...drawnReach(burning), ...pipeGlow(burning) };

  const state: JetState = {
    burner: jet.burner,
    breathes: jet.breathes,
    pressureRatio: jet.pressureRatio,
    mach: jet.mach,
    temperatureKelvin: jet.temperatureKelvin,
    velocityMetersPerSecond: jet.velocityMetersPerSecond,
    radiusMeters: jet.radiusMeters,
    coreLengthMeters: jet.coreLengthMeters,
    spreadNear: jet.spreadNear,
    spreadFar: jet.spreadFar,
    shockSpacingMeters: jet.shockSpacingMeters,
    shockHeat: jet.shockHeat,
    shockLengthMeters: jet.shockLengthMeters,
    firstDisk: jet.firstDisk,
    afterburningKelvin: jet.afterburningKelvin,
    kineticKelvin: jet.kineticKelvin,
    thinning: jet.thinning,
    exitTemperatureKelvin: jet.exitTemperatureKelvin,
    lipTemperatureKelvin: jet.lipTemperatureKelvin,
    compression: jet.compression,
    sootSurvival: jet.sootSurvival,
    sootFormed: jet.sootFormed,
    adaptation: jet.adaptation,
    glow: jet.glow,
    pipeFlame: jet.pipeFlame,
    reachMeters: jet.reachMeters,
    outerNearMeters: 0,
    outerFarMeters: 0,
  };

  return writeOuter(state, params);
};
