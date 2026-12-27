import type { ContrailFuel } from "../types";

// What a missile's motor burns, and what that leaves in the air
// See docs/design/contrails.md, "What a missile's motor leaves"

/**
 * A solid propellant, per kilogram burnt, once the air has finished burning
 * what its oxidiser did not: its water and its heat as a jet's fuel has them,
 * and its smoke.
 */
export type MissilePropellant = ContrailFuel & {
  /** Its smoke, as the solids it leaves: alumina and soot, kg/kg */
  smokeYield: number;

  /** The smoke's extinction per kilogram, m²/kg. An estimate */
  smokeExtinctionSquareMetersPerKilogram: number;

  /** The share of what the smoke stops that it scatters. An estimate */
  smokeAlbedo: number;
};

/**
 * Missile propellants by name, by the smoke they leave.
 */
export const MISSILE_PROPELLANT = {
  /**
   * Ammonium perchlorate, rubber and 18 % aluminium: the aluminium burns to
   * 1.89 times its mass of alumina, a dense white trail in any weather
   */
  aluminized: {
    waterIndex: 0.28,
    heatJoulesPerKilogram: 11.7e6,
    iceIndex: 1e15,
    smokeYield: 0.34,
    smokeExtinctionSquareMetersPerKilogram: 700,
    smokeAlbedo: 0.97,
  },

  /**
   * The same without the aluminium, but for a per cent of solids that steady
   * its burning: a faint haze, and a white trail only where its water condenses
   */
  reducedSmoke: {
    waterIndex: 0.32,
    heatJoulesPerKilogram: 6.3e6,
    iceIndex: 1e15,
    smokeYield: 0.01,
    smokeExtinctionSquareMetersPerKilogram: 700,
    smokeAlbedo: 0.8,
  },

  /**
   * Nitramines and nitrate esters, with no perchlorate: next to nothing, but
   * for the water that condenses in the cold up high
   */
  minimumSmoke: {
    waterIndex: 0.23,
    heatJoulesPerKilogram: 8e6,
    iceIndex: 1e15,
    smokeYield: 0.004,
    smokeExtinctionSquareMetersPerKilogram: 700,
    smokeAlbedo: 0.8,
  },
} as const satisfies Record<string, MissilePropellant>;

/** A missile propellant's name */
export type MissilePropellantName = keyof typeof MISSILE_PROPELLANT;

/**
 * One missile's motor.
 */
export type MissileMotorSettings = {
  /** What it burns: a name, or the propellant's numbers */
  propellant?: MissilePropellantName | MissilePropellant;

  /** How much of it, kilograms */
  propellantKilograms?: number;

  /** How long it burns, seconds, evenly */
  burnSeconds?: number;

  /** Its thrust, newtons: it stirs the trail, and so widens it */
  thrustNewtons?: number;

  /** Its nozzle's exit, across, metres: how wide the trail starts */
  nozzleDiameterMeters?: number;
};

/**
 * A short range missile's motor, the Sidewinder's Mk 36: 2660 lbf for 5.23 s,
 * and the propellant that takes at a specific impulse of 235 s. Its nozzle is
 * an estimate, inside its 5 inch case.
 * @returns A fresh motor
 * @example
 * ```tsx
 * import { defaultMissileMotorSettings } from "@aeronautic/contrails";
 *
 * console.log(defaultMissileMotorSettings().burnSeconds); // 5.23
 * ```
 */
export const defaultMissileMotorSettings =
  (): Required<MissileMotorSettings> => ({
    propellant: "aluminized",
    propellantKilograms: 27,
    burnSeconds: 5.23,
    thrustNewtons: 11_830,
    nozzleDiameterMeters: 0.1,
  });

/**
 * A propellant by name, or as given.
 * @param propellant The name or the numbers
 * @returns The numbers
 * @internal
 */
export const resolvePropellant = (
  propellant: MissilePropellantName | MissilePropellant,
): MissilePropellant =>
  typeof propellant === "string" ? MISSILE_PROPELLANT[propellant] : propellant;
