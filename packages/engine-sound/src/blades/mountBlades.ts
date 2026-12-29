import { STANDARD_GRAVITY, takeSettings } from "@aeronautic/core";
import { MountedBlades } from "../sources/MountedBlades";
import {
  defaultPropeller,
  defaultRotor,
  type EngineSoundPropellerOptions,
  type EngineSoundRotorOptions,
  type MountedPropeller,
  type MountedRotor,
} from "./bladeOptions";
import { propellerNoise } from "./propellerNoise";
import { rotorNoise } from "./rotorNoise";

const FORWARD = [0, 0, -1] as const;
const UP = [0, 1, 0] as const;

/** @internal */
export const createPropeller = (
  { at, forward = FORWARD, ...given }: EngineSoundPropellerOptions,
  place: number,
): MountedBlades =>
  new MountedBlades(
    {
      ...takeSettings(defaultPropeller(), given),
      at,
      axis: forward,
      sound: propellerNoise,
    },
    place,
  );

/** @internal */
export const controlPropeller = (
  { rotorSpeed, thrust, shaftPower }: MountedBlades,
  remove: () => void,
): MountedPropeller => ({
  get rotorSpeedRadiansPerSecond() {
    return rotorSpeed.now;
  },
  set rotorSpeedRadiansPerSecond(speed) {
    rotorSpeed.now = speed;
  },
  get thrustNewtons() {
    return thrust.now;
  },
  set thrustNewtons(newtons) {
    thrust.now = newtons;
  },
  get shaftPowerWatts() {
    return shaftPower.now;
  },
  set shaftPowerWatts(watts) {
    shaftPower.now = watts;
  },
  remove,
});

/**
 * A rotor's blades, and the mass they hold up, to be changed.
 * @internal
 */
export const createRotor = (
  { at, up = UP, ...given }: EngineSoundRotorOptions,
  place: number,
) => {
  const { massKilograms, ...turning } = takeSettings(defaultRotor(), given);
  const load = { massKilograms };
  const blades = new MountedBlades(
    {
      ...turning,
      at,
      axis: up,
      sound: rotorNoise,
      thrustNewtons: (values) =>
        load.massKilograms * STANDARD_GRAVITY * values.loadFactor,
      // The charts are read by the thrust alone
      shaftPowerWatts: 0,
    },
    place,
  );

  return { blades, load };
};

/** @internal */
export const controlRotor = (
  { blades, load }: ReturnType<typeof createRotor>,
  remove: () => void,
): MountedRotor => ({
  get rotorSpeedRadiansPerSecond() {
    return blades.rotorSpeed.now;
  },
  set rotorSpeedRadiansPerSecond(speed) {
    blades.rotorSpeed.now = speed;
  },
  get massKilograms() {
    return load.massKilograms;
  },
  set massKilograms(kilograms) {
    load.massKilograms = kilograms;
  },
  remove,
});
