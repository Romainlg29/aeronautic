import {
  defaultFlightInput,
  type Flight,
  type FlightInput,
  type FlightValues,
} from "@aeronautic/core";
import type { AudioListener, Object3D } from "three";
import type { EngineSoundAirflowOptions } from "./airflow/airflowOptions";
import type {
  EngineSoundPropellerOptions,
  EngineSoundRotorOptions,
} from "./blades/bladeOptions";
import type { EngineSoundBoomOptions } from "./boom/boomOptions";
import type { EngineSoundParams, EngineSoundPresetName } from "./engine";

/**
 * Where the aircraft's frame sits on its object, and which way it faces.
 */
export type EngineSoundFrame = {
  /** Which way the aircraft flies, in the object's frame. By default -Z */
  forward?: readonly [number, number, number];

  /** Which way is up for it. By default +Y */
  up?: readonly [number, number, number];
};

/** How it is played: the volume, and what the ear or the microphone does. */
export type EngineSoundLook = {
  /** Everything's volume, 0 to 1 and over */
  volume: number;

  /**
   * How loud a sound plays as loud as the speakers go, in decibels of sound
   * pressure. A jet in reheat is about 135 fifty metres off
   */
  fullScaleDecibels: number;

  /**
   * How much of the difference between loud and faint is taken out, 0 to 1, as
   * the ear and a recordist do. At zero the levels are the real ones, and an
   * idling engine is lost under one in reheat
   */
  adaptation: number;
};

/**
 * What can change as the aircraft flies. The flight's are read only without a
 * `flight`.
 */
export type EngineSoundSettings = Partial<
  EngineSoundLook &
    Pick<
      FlightInput,
      | "airspeedMetersPerSecond"
      | "angleOfAttackRadians"
      | "altitudeMeters"
      | "temperatureOffsetKelvin"
      | "relativeHumidity"
      | "throttle"
    > & {
      /** How fast the scene runs: 1 is real time, and 0 paused, and silent */
      timeScale: number;
    }
>;

/** What an engine's throttle is: a number, or read from the flight. */
export type EngineThrottle =
  | number
  | ((values: Readonly<FlightValues>) => number);

/** One engine: what it is, where, and how hard it runs. */
export type EngineSoundNozzleOptions = Partial<EngineSoundParams> & {
  /** Which engine to start from. `fighter` by default */
  preset?: EngineSoundPresetName;

  /** A node at the nozzle, or a position in the aircraft's object's frame */
  at: Object3D | readonly [number, number, number];

  /**
   * 0 idle, 1 military power, 1.1 full reheat. By default the flight's; a
   * function reads it from the flight, every frame
   */
  throttle?: EngineThrottle;

  /** Whether it runs at all. Yes by default */
  on?: boolean;
};

/** An engine in place: its switch, its throttle, and how to take it off. */
export type MountedNozzle = {
  on: boolean;
  throttle: EngineThrottle;
  remove: () => void;
};

/** How one aircraft's engines are set up. */
export type EngineSoundOptions = EngineSoundSettings & {
  /** The aircraft: its world transform is read every frame, in metres */
  object?: Object3D | null;

  /** The ears: three's `AudioListener`, on the camera. None is silence */
  listener?: AudioListener | null;

  nozzles?: readonly EngineSoundNozzleOptions[];
  propellers?: readonly EngineSoundPropellerOptions[];

  /** A helicopter's rotors, the tail's too */
  rotors?: readonly EngineSoundRotorOptions[];

  /**
   * The airframe whose wind is heard, as it flies by: `{}` is a light
   * fighter's. None by default
   */
  airflow?: EngineSoundAirflowOptions | null;

  /**
   * The airframe whose sonic boom is heard, `{}` being a light fighter's. None
   * by default
   */
  boom?: EngineSoundBoomOptions | null;
  frame?: EngineSoundFrame;

  /**
   * The flight to read, every frame. What it gives wins over the settings
   */
  flight?: Flight | null;
};

/** What the engines' sound comes to now. */
export type EngineSoundState = {
  /**
   * Whether the browser lets it play: not before the page is clicked or a key
   * pressed
   */
  isPlaying: boolean;
};

/**
 * How it is played, by default.
 * @returns A new object
 * @internal
 */
export const defaultEngineSoundLook = (): EngineSoundLook => ({
  volume: 1,
  fullScaleDecibels: 140,
  adaptation: 0.5,
});

/**
 * Every setting at its default: at military power, standing at sea level.
 * @returns A new object
 * @example
 * ```tsx
 * import { defaultEngineSoundSettings } from "@aeronautic/engine-sound";
 *
 * console.log(defaultEngineSoundSettings().fullScaleDecibels); // 140
 * ```
 */
export const defaultEngineSoundSettings = (): Required<EngineSoundSettings> => {
  const flight = defaultFlightInput();

  return {
    ...defaultEngineSoundLook(),
    airspeedMetersPerSecond: flight.airspeedMetersPerSecond,
    angleOfAttackRadians: flight.angleOfAttackRadians,
    altitudeMeters: flight.altitudeMeters,
    temperatureOffsetKelvin: flight.temperatureOffsetKelvin,
    relativeHumidity: flight.relativeHumidity,
    throttle: 1,
    timeScale: 1,
  };
};
