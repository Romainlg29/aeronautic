import { createHelicopter } from "../../src/helicopter";
import type { HelicopterOptions } from "../../src/helicopterOptions";

/**
 * A UH-60A, about its centre of mass.
 * @param options What to change
 * @returns The aircraft
 */
export const helicopter = (options: Partial<HelicopterOptions> = {}) =>
  createHelicopter({
    massKilograms: 7500,
    maxPowerWatts: 2_100_000,
    dragAreaSquareMeters: 3.265,
    rotor: {
      at: [0, 2.1, -0.2],
      radiusMeters: 8.18,
      blades: 4,
      chordMeters: 0.53,
      twistRadians: 0.31,
      rotorSpeedRadiansPerSecond: 27,
    },
    tailRotor: {
      at: [0.35, 2.2, 9.9],
      radiusMeters: 1.68,
      blades: 4,
      chordMeters: 0.25,
      twistRadians: 0.31,
      rotorSpeedRadiansPerSecond: 124,
    },
    wheels: [
      { at: [-1.35, -1.65, -1.6], radiusMeters: 0.35, hasBrake: true },
      { at: [1.35, -1.65, -1.6], radiusMeters: 0.35, hasBrake: true },
      { at: [0, -1.65, 8], radiusMeters: 0.25, hasBrake: false },
    ],
    ...options,
  });
