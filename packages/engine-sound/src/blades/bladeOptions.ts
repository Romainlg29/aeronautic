import type { FlownNumber } from "../sources/FlownValue";
import type { SourcePlace } from "../sources/MountedSource";

// What a propeller and a rotor are given as. The names are the ones
// `@aeronautic/rotor` draws them by

/** The blades of a propeller or a rotor. */
export type EngineSoundBlades = {
  /** From the hub to a blade's tip, metres */
  radiusMeters: number;

  /** How many blades */
  blades: number;

  /** How wide a blade is, metres */
  chordMeters: number;
};

/** How fast blades turn. */
type Turning = {
  /** How fast they turn. A function reads it from the flight, every frame */
  rotorSpeedRadiansPerSecond: FlownNumber;
};

/** What a propeller does, each a number or a function of the flight. */
export type EngineSoundPropellerWork = Turning & {
  /** What it pulls with, newtons */
  thrustNewtons: FlownNumber;

  /** What turning it takes, watts */
  shaftPowerWatts: FlownNumber;
};

/** What a helicopter's rotor does. */
export type EngineSoundRotorWork = Turning & {
  /**
   * What it holds up at one g, kilograms. The flight's load factor multiplies
   * it
   */
  massKilograms: number;
};

/** One propeller: what it is, where, and what it does. */
export type EngineSoundPropellerOptions = Partial<
  EngineSoundBlades & EngineSoundPropellerWork
> & {
  /** A node at its hub, or a position in the aircraft's object's frame */
  at: SourcePlace;

  /** Which way it pulls, in the frame of `at`. By default -Z */
  forward?: readonly [number, number, number];
};

/** One of a helicopter's rotors: what it is, where, and what it does. */
export type EngineSoundRotorOptions = Partial<
  EngineSoundBlades & EngineSoundRotorWork
> & {
  /** A node at its hub, or a position in the aircraft's object's frame */
  at: SourcePlace;

  /** Which way it lifts, in the frame of `at`. By default +Y */
  up?: readonly [number, number, number];
};

/** A propeller in place: what it does, and how to take it off. */
export type MountedPropeller = EngineSoundPropellerWork & {
  remove: () => void;
};

/** A rotor in place: what it does, and how to take it off. */
export type MountedRotor = EngineSoundRotorWork & { remove: () => void };

/**
 * A light aircraft's propeller at full power, at 50 m/s.
 * @returns A new object
 * @internal
 */
export const defaultPropeller = () => ({
  radiusMeters: 0.95,
  blades: 2,
  chordMeters: 0.14,
  rotorSpeedRadiansPerSecond: 262 as FlownNumber,
  thrustNewtons: 1900 as FlownNumber,
  shaftPowerWatts: 119_000 as FlownNumber,
});

/**
 * A utility helicopter's main rotor, a UH-60's.
 * @returns A new object
 * @internal
 */
export const defaultRotor = () => ({
  radiusMeters: 8.18,
  blades: 4,
  chordMeters: 0.53,
  rotorSpeedRadiansPerSecond: 27 as FlownNumber,
  massKilograms: 8000,
});
