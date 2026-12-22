/**
 * Every engine's trail, laid at the same ages: flat, one entry an age.
 */
export type LaidTrails = {
  /** Where each engine's exhaust is, in the canonical frame now, three an age */
  centres: Float64Array[];

  /** `TrailPoint`'s way back, three an age, and what its exhaust was left with */
  back: Float64Array;
  fuelPerMeterKilograms: Float64Array;
  speedMetersPerSecond: Float64Array;

  /** @internal Each engine's vortex core and the time it takes to reach it */
  _cores: Float64Array;
  _settles: Float64Array;
};

/**
 * Make room for `layAll` to lay trails in.
 * @param engines How many trails
 * @param ages How many ages, at most
 * @returns The room
 * @example
 * ```tsx
 * import { createLaidTrails } from "@aeronautic/contrails/physics";
 *
 * const laidTrails = createLaidTrails(2, 64);
 *
 * console.log(laidTrails);
 * ```
 */
export const createLaidTrails = (
  engines: number,
  ages: number,
): LaidTrails => ({
  centres: Array.from({ length: engines }, () => new Float64Array(ages * 3)),
  back: new Float64Array(ages * 3),
  fuelPerMeterKilograms: new Float64Array(ages),
  speedMetersPerSecond: new Float64Array(ages),
  _cores: new Float64Array(engines),
  _settles: new Float64Array(engines),
});
