import { BLADES, MOST_BLADED } from "../stateLayout";

/**
 * What each propeller and rotor of the aircraft being stepped does, by
 * `BLADES`, as its results have it.
 * @internal
 */
export const bladeWork = new Float64Array(MOST_BLADED * BLADES.stride);

/**
 * Write what the blades did.
 * @param results Every aircraft's results
 * @param to Where this one's start
 * @hot
 * @internal
 */
export const writeBlades = (results: Float64Array, to: number) => {
  results.set(bladeWork, to + BLADES.first);
};
