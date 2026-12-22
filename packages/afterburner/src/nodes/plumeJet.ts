import { mixLayer, shockTrain, burnInAir } from "./jet/air";
import { drawnReach, pipeGlow, fieldWidth } from "./jet/extent";
import { runEngine, nozzleFlow, expandJet } from "./jet/nozzle";
import type { PlumeEngineNodes, PlumeProfileNodes } from "./plumeTypes";

/**
 * The jet one engine makes, worked out from its params. Mirrors `jetState`.
 * @param engine The engine's params, scaled to its world
 * @param profile The air it runs in
 * @returns What the jet is, less what the fragment does not need here
 * @example
 * ```tsx
 * import { type PlumeEngineNodes, type PlumeProfileNodes, plumeJet } from "@aeronautic/afterburner/nodes";
 *
 * declare const engine: PlumeEngineNodes;
 * declare const profile: PlumeProfileNodes;
 *
 * const jet = plumeJet(engine, profile);
 *
 * console.log(jet.reach, jet.coreLength);
 * ```
 */
export const plumeJet = (
  engine: PlumeEngineNodes,
  profile: PlumeProfileNodes,
) => {
  const run = {
    engine,
    profile,
    air: profile.air,
    ...runEngine(engine, profile),
  };
  const lip = { ...run, ...nozzleFlow(run) };
  const expanded = { ...lip, ...expandJet(lip) };
  const layer = { ...expanded, ...mixLayer(expanded) };
  const train = { ...layer, ...shockTrain(layer) };
  const burning = { ...train, ...burnInAir(train) };
  const jet = { ...burning, ...drawnReach(burning), ...pipeGlow(burning) };

  return { ...jet, ...fieldWidth(jet) };
};
