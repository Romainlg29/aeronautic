import { STANDARD_GRAVITY } from "@aeronautic/core";

// The air a rotor pushes down to hold itself up: momentum theory
// See docs/design/rotor.md

/**
 * The most its blades can lift, as C_T over the solidity: past it they stall,
 * so a rotor running down stops lifting
 */
const MOST_BLADE_LOADING = 0.15;

/** A rotor's shape, as far as its lift goes. */
export type RotorDisc = {
  radiusMeters: number;
  blades: number;
  chordMeters: number;
};

/**
 * How much of the disc is blade.
 * @param disc The rotor
 * @returns The solidity
 * @example
 * ```tsx
 * import { solidity } from "@aeronautic/rotor/physics";
 *
 * console.log(solidity({ radiusMeters: 8.18, blades: 4, chordMeters: 0.53 }));
 * ```
 */
export const solidity = ({
  radiusMeters,
  blades,
  chordMeters,
}: RotorDisc): number =>
  (blades * chordMeters) / (Math.PI * Math.max(radiusMeters, 1e-3));

/**
 * What a rotor lifts with: what is asked of it, or what its blades can give
 * at the speed they turn.
 * @param disc The rotor
 * @param askedNewtons What is asked
 * @param rotorSpeedRadiansPerSecond How fast it turns
 * @param densityKilogramsPerCubicMeter The air
 * @returns The thrust, newtons
 * @example
 * ```tsx
 * import { rotorThrust } from "@aeronautic/rotor/physics";
 *
 * const disc = { radiusMeters: 8.18, blades: 4, chordMeters: 0.53 };
 *
 * console.log(rotorThrust(disc, 78_000, 27, 1.225)); // 78000
 * ```
 */
export const rotorThrust = (
  disc: RotorDisc,
  askedNewtons: number,
  rotorSpeedRadiansPerSecond: number,
  densityKilogramsPerCubicMeter: number,
): number => {
  const tip = rotorSpeedRadiansPerSecond * disc.radiusMeters;
  const area = Math.PI * disc.radiusMeters ** 2;
  const most =
    MOST_BLADE_LOADING *
    solidity(disc) *
    densityKilogramsPerCubicMeter *
    area *
    tip *
    tip;

  return Math.min(Math.max(askedNewtons, 0), most);
};

/**
 * The weight a rotor holds up, newtons.
 * @param massKilograms The mass
 * @param loadFactor What it lifts over it
 * @returns Newtons
 * @internal
 */
export const weight = (massKilograms: number, loadFactor: number): number =>
  massKilograms * STANDARD_GRAVITY * Math.max(loadFactor, 0);

/**
 * How fast a rotor draws the air down through its disc: momentum theory's
 * hover, eased by airspeed as Glauert has it. The wake under it doubles it.
 * @param thrustNewtons What it lifts with
 * @param radiusMeters Its radius
 * @param densityKilogramsPerCubicMeter The air
 * @param airspeedMetersPerSecond How fast it flies along
 * @returns The induced velocity at the disc, metres per second
 * @example
 * ```tsx
 * import { inducedVelocity } from "@aeronautic/rotor/physics";
 *
 * console.log(inducedVelocity(78_450, 8.18, 1.225)); // about 12.3
 * ```
 */
export const inducedVelocity = (
  thrustNewtons: number,
  radiusMeters: number,
  densityKilogramsPerCubicMeter: number,
  airspeedMetersPerSecond = 0,
): number => {
  const area = Math.PI * Math.max(radiusMeters, 1e-3) ** 2;
  const hoverSquared =
    Math.max(thrustNewtons, 0) /
    (2 * Math.max(densityKilogramsPerCubicMeter, 1e-6) * area);

  // v² (v² + V²) = v_h⁴, whose root needs no steps
  const speedSquared = airspeedMetersPerSecond ** 2;

  return Math.sqrt(
    Math.sqrt((speedSquared / 2) ** 2 + hoverSquared ** 2) - speedSquared / 2,
  );
};
