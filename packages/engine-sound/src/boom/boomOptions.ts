import { pickSettings } from "@aeronautic/core";

/** The airframe, as far as its shock wave goes: its size and its weight. */
export type EngineSoundAirframe = {
  /** From nose to tail, in metres. A longer aircraft's boom lasts longer */
  lengthMeters: number;

  /** The most of it a cut across it goes through, wings and all, in m² */
  crossSectionSquareMeters: number;

  /** What the wings hold up, in kilograms */
  massKilograms: number;
};

/** A sonic boom, as it reaches the listener. */
export type HeardBoom = {
  /**
   * How far the front shock pushes the pressure over the air's, in pascals.
   * Hard ground throws it back and doubles it, which is left out
   */
  overpressurePascals: number;

  /** From the front shock to the rear one: the two bangs */
  durationSeconds: number;

  /** How long ago it left the aircraft */
  delaySeconds: number;
};

/** How an aircraft's sonic boom is set up. */
export type EngineSoundBoomOptions = Partial<EngineSoundAirframe> & {
  /** Which way is up in the world, for the air's layers. By default +Y */
  worldUp?: readonly [number, number, number];

  /**
   * Called as a boom arrives, whether or not the browser lets it play: to
   * shake a camera, say
   */
  onBoom?: (boom: HeardBoom) => void;
};

const FIGHTER: EngineSoundAirframe = {
  lengthMeters: 15,
  crossSectionSquareMeters: 2.5,
  massKilograms: 12_000,
};

/**
 * An airframe in full: a light fighter's, but for what is given.
 * @param given What differs
 * @returns A new object
 * @internal
 */
export const resolveAirframe = (
  given: Partial<EngineSoundAirframe> = {},
): EngineSoundAirframe => {
  const { lengthMeters, crossSectionSquareMeters, massKilograms } =
    pickSettings(FIGHTER, given);

  return {
    lengthMeters: lengthMeters ?? FIGHTER.lengthMeters,
    crossSectionSquareMeters:
      crossSectionSquareMeters ?? FIGHTER.crossSectionSquareMeters,
    massKilograms: massKilograms ?? FIGHTER.massKilograms,
  };
};
