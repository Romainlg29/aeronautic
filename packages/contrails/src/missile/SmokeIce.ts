import type { MoistAir } from "@aeronautic/core";
import { plumeAtDilution, plumeFormation } from "../plume";
import type { MissilePropellant } from "./propellants";

const SIZE = 128;

/** From exhaust still nearly pure to air it has been lost in */
const LAST_DILUTION = 1e7;
const LOG_LAST = Math.log(LAST_DILUTION);

/**
 * The water of a motor's exhaust that condenses, droplets then ice, as the
 * light a kilogram of propellant's stops: worked out for the day at dilutions
 * evenly apart in their logarithm, and read between them.
 * @internal
 */
export class SmokeIce {
  /** Whether any of it condenses, in this air */
  condenses = false;

  protected readonly _extinctions = new Float64Array(SIZE);

  /**
   * Work it out again.
   * @param propellant What it burns
   * @param efficiency How much of its heat pushes the missile
   * @param air The air
   */
  fill(propellant: MissilePropellant, efficiency: number, air: MoistAir) {
    const formation = plumeFormation(air, propellant, efficiency);
    const emission = { fuelPerMeterKilograms: 1, efficiency, formation };

    this.condenses = Number.isFinite(formation.dilution);

    for (let index = 0; index < SIZE; index++) {
      const dilution = Math.exp((LOG_LAST * index) / (SIZE - 1));

      this._extinctions[index] = this.condenses
        ? plumeAtDilution(dilution, emission, air, propellant).extinctionMeters
        : 0;
    }
  }

  /**
   * Read it at a dilution.
   * @param dilution Kilograms of air per kilogram of propellant
   * @returns Its extinction, m²/kg of propellant
   * @hot
   */
  at(dilution: number): number {
    if (!this.condenses) return 0;

    const { _extinctions: extinctions } = this;
    const place = (Math.log(Math.max(dilution, 1)) / LOG_LAST) * (SIZE - 1);
    const low = Math.min(Math.floor(place), SIZE - 2);
    const share = Math.min(place - low, 1);

    return extinctions[low] + (extinctions[low + 1] - extinctions[low]) * share;
  }
}
