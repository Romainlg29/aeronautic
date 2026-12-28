import type { Object3D } from "three";
import {
  moistAir,
  ramPressure,
  SEA_LEVEL_KELVIN,
  SEA_LEVEL_PASCALS,
  type MoistAir,
} from "./atmosphere";
import type {
  FlightInput,
  FlightTrackOptions,
  FlightValues,
} from "./flightTypes";
import { FlightTracker } from "./FlightTracker";

export type {
  FlightInput,
  FlightTrackOptions,
  FlightValues,
} from "./flightTypes";

// One aircraft's flight, shared by everything drawn from it
// See docs/design/core.md

/**
 * Level at sea level on a standard, middling-humid day, at full reheat.
 * @returns Fresh inputs
 * @example
 * ```tsx
 * import { defaultFlightInput } from "@aeronautic/core";
 *
 * const cruise = { ...defaultFlightInput(), altitudeMeters: 10_000 };
 *
 * console.log(cruise.throttle);
 * ```
 */
export const defaultFlightInput = (): FlightInput => ({
  airspeedMetersPerSecond: 0,
  angleOfAttackRadians: 0,
  sideslipRadians: 0,
  loadFactor: 1,
  rollRateRadiansPerSecond: 0,
  pitchRateRadiansPerSecond: 0,
  yawRateRadiansPerSecond: 0,
  throttle: 1.1,
  roll: 0,
  pitch: 0,
  yaw: 0,
  flaps: 0,
  airbrake: 0,
  gear: 0,
  altitudeMeters: 0,
  gustUpMetersPerSecond: 0,
  gustRightMetersPerSecond: 0,
  temperatureOffsetKelvin: 0,
  relativeHumidity: 0.6,
});

// Dry air's density at sea level on a standard day, kg/m³
const STANDARD_DENSITY = 1.225;

/**
 * One aircraft's flight: a mutable store, read every frame for free.
 *
 * `values` is one object for the flight's life, written in place: hold on to
 * it and read it in a frame callback. `version` counts the writes, so a
 * reader can skip work when nothing changed, and `subscribe` hears every one.
 * @example
 * ```tsx
 * import { Flight } from "@aeronautic/core";
 *
 * const flight = new Flight({ altitudeMeters: 3000, throttle: 1 });
 *
 * flight.set({ airspeedMetersPerSecond: 240 });
 * flight.subscribe(() => console.log(flight.values.mach));
 * ```
 */
export class Flight {
  /** Everything it knows. Written in place: read it, don't write it */
  readonly values: FlightValues;

  /** Counts every write, so a reader can tell when something changed */
  version = 0;

  protected readonly _listeners = new Set<() => void>();

  // The moist air last worked out, and what it was worked out for
  protected _air: MoistAir;
  protected _airKey = [Number.NaN, Number.NaN, Number.NaN];

  protected readonly _tracker = new FlightTracker();

  constructor(input: Partial<FlightInput> = {}) {
    const start = { ...defaultFlightInput(), ...input };

    this._air = moistAir(
      start.altitudeMeters,
      start.relativeHumidity,
      start.temperatureOffsetKelvin,
    );

    this.values = {
      ...start,
      mach: 0,
      dynamicPressurePascals: 0,
      temperatureKelvin: SEA_LEVEL_KELVIN,
      pressurePascals: SEA_LEVEL_PASCALS,
      pressureRatio: 1,
      densityKilogramsPerCubicMeter: 0,
      densityRatio: 1,
      soundMetersPerSecond: 0,
      dewPointKelvin: 0,
      ram: 1,
    };

    this.derive();
  }

  /** The moist air it flies through, as the atmosphere gives it */
  get air(): Readonly<MoistAir> {
    return this._air;
  }

  /**
   * Write some of the flight and keep the rest. Cheap enough for every frame,
   * and for several writes a frame: the air is only worked out again when the
   * altitude or the day changes.
   * @param input What to change
   * @returns The flight
   */
  set(input: Partial<FlightInput>): this {
    const values = this.values as Record<keyof FlightInput, number>;
    let changed = false;

    for (const key in input) {
      const value = input[key as keyof FlightInput];

      if (value === undefined || values[key as keyof FlightInput] === value) {
        continue;
      }

      values[key as keyof FlightInput] = value;
      changed = true;
    }

    if (changed) {
      this.derive();
      this.notify();
    }

    return this;
  }

  /**
   * Hear every write.
   * @param listener Called after each one
   * @returns How to stop hearing them
   */
  subscribe(listener: () => void): () => void {
    this._listeners.add(listener);

    return () => {
      this._listeners.delete(listener);
    };
  }

  /**
   * Work the flight out from how an object moved since the last call: its speed,
   * its angles, its load factor and rates, and its height over `seaLevelY`.
   *
   * Call it once a frame. The first call, and one after a long gap, only starts
   * watching. The throttle, the controls and the day keep what was written.
   * @param object What flies: its world transform, in metres
   * @param deltaSeconds How long since the last call
   * @param options Which way the object faces, sea level, and the wind
   * @returns The flight
   */
  track(
    object: Object3D,
    deltaSeconds: number,
    options: FlightTrackOptions = {},
  ): this {
    return this._tracker.read(object, deltaSeconds, options)
      ? this.set(this._tracker.input)
      : this;
  }

  /** Start tracking over: the next `track` only starts watching */
  resetTracking() {
    this._tracker.reset();
  }

  /**
   * Work out what follows from the inputs: the air if the day or the altitude
   * changed, and the speeds.
   */
  protected derive() {
    const values = this.values;

    if (
      values.altitudeMeters !== this._airKey[0] ||
      values.temperatureOffsetKelvin !== this._airKey[1] ||
      values.relativeHumidity !== this._airKey[2]
    ) {
      this._air = moistAir(
        values.altitudeMeters,
        values.relativeHumidity,
        values.temperatureOffsetKelvin,
      );

      this._airKey[0] = values.altitudeMeters;
      this._airKey[1] = values.temperatureOffsetKelvin;
      this._airKey[2] = values.relativeHumidity;

      const air = this._air;

      values.temperatureKelvin = air.temperatureKelvin;
      values.pressurePascals = air.pressurePascals;
      values.pressureRatio = air.pressurePascals / SEA_LEVEL_PASCALS;
      values.densityKilogramsPerCubicMeter = air.densityKilogramsPerCubicMeter;
      values.densityRatio =
        air.densityKilogramsPerCubicMeter / STANDARD_DENSITY;
      values.soundMetersPerSecond = air.soundMetersPerSecond;
      values.dewPointKelvin = air.dewPointKelvin;
    }

    const speed = Math.max(values.airspeedMetersPerSecond, 0);

    values.mach = speed / values.soundMetersPerSecond;
    values.dynamicPressurePascals =
      0.5 * values.densityKilogramsPerCubicMeter * speed * speed;
    values.ram = ramPressure(values.mach);
  }

  protected notify() {
    this.version++;

    for (const listener of this._listeners) {
      listener();
    }
  }
}
