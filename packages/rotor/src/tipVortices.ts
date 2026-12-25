import {
  AIR_CP,
  AIR_GAS_CONSTANT,
  LATENT_HEAT,
  mixingRatio,
  saturationPressure,
  type MoistAir,
} from "@aeronautic/core";
import type { RotorDisc } from "./momentum";

// The vortex each blade's tip leaves, and the cloud in its core
// See docs/design/rotor.md

/** A fresh core's radius over the chord, and its eddies over the air's own */
const CORE_CHORDS = 0.05;
const SQUIRE = 2e-4;
const LAMB = 1.25643;
const KINEMATIC_VISCOSITY = 1.48e-5;

/** How far out a core's cloud is looked for, in core radii */
const CLOUD_CORES = 6;
const CLOUD_STEPS = 48;

/** The droplets' radius: no time to grow bigger. An estimate */
const DROPLET_METERS = 2e-6;

/** A rotor and what it lifts, as its tips' vortices see it. */
export type TipVortexInput = {
  disc: RotorDisc;
  thrustNewtons: number;
  rotorSpeedRadiansPerSecond: number;
  densityKilogramsPerCubicMeter: number;
};

/**
 * How strongly each tip's vortex turns: the lift round a blade, all of it
 * rolled up at its tip.
 * @param input The rotor and its thrust
 * @returns The circulation, square metres per second
 * @example
 * ```tsx
 * import { tipCirculation } from "@aeronautic/rotor/physics";
 *
 * const circulation = tipCirculation({
 *   disc: { radiusMeters: 8.18, blades: 4, chordMeters: 0.53 },
 *   thrustNewtons: 78_450,
 *   rotorSpeedRadiansPerSecond: 27,
 *   densityKilogramsPerCubicMeter: 1.225,
 * });
 *
 * console.log(circulation); // about 18
 * ```
 */
export const tipCirculation = ({
  disc,
  thrustNewtons,
  rotorSpeedRadiansPerSecond,
  densityKilogramsPerCubicMeter,
}: TipVortexInput): number =>
  rotorSpeedRadiansPerSecond > 0
    ? (2 * thrustNewtons) /
      (disc.blades *
        densityKilogramsPerCubicMeter *
        rotorSpeedRadiansPerSecond *
        disc.radiusMeters ** 2)
    : 0;

/**
 * How wide a vortex's core is at an age, by Squire: it spreads as its own
 * eddies stir it.
 * @param chordMeters The blade's chord
 * @param circulation How strongly it turns, square metres per second
 * @param ageSeconds How old it is
 * @returns The core's radius, metres
 * @example
 * ```tsx
 * import { coreRadius } from "@aeronautic/rotor/physics";
 *
 * console.log(coreRadius(0.53, 18, 0.2));
 * ```
 */
export const coreRadius = (
  chordMeters: number,
  circulation: number,
  ageSeconds: number,
): number => {
  const eddies = 1 + (SQUIRE * circulation) / KINEMATIC_VISCOSITY;

  return Math.sqrt(
    (CORE_CHORDS * chordMeters) ** 2 +
      4 * LAMB * eddies * KINEMATIC_VISCOSITY * Math.max(ageSeconds, 0),
  );
};

/**
 * How far the pressure falls inside a vortex: what holds the air turning in,
 * for Vatistas' profile.
 * @param circulation How strongly it turns, square metres per second
 * @param coreMeters Its core's radius
 * @param distanceMeters How far from its middle
 * @param densityKilogramsPerCubicMeter The air
 * @returns Pascals under the air round it
 * @example
 * ```tsx
 * import { corePressureDrop } from "@aeronautic/rotor/physics";
 *
 * console.log(corePressureDrop(18, 0.04, 0, 1.225));
 * ```
 */
export const corePressureDrop = (
  circulation: number,
  coreMeters: number,
  distanceMeters: number,
  densityKilogramsPerCubicMeter: number,
): number => {
  const swirl = circulation / (2 * Math.PI * coreMeters);
  const out = (distanceMeters / coreMeters) ** 2;

  return (
    0.5 *
    densityKilogramsPerCubicMeter *
    swirl *
    swirl *
    (Math.PI / 2 - Math.atan(out))
  );
};

/**
 * The water that condenses where the pressure falls, its own heat given back.
 * @param air The air round the vortex
 * @param dropPascals How far the pressure falls
 * @returns Kilograms per cubic metre
 */
const condensed = (air: MoistAir, dropPascals: number): number => {
  const pressure = Math.max(
    air.pressurePascals - dropPascals,
    0.3 * air.pressurePascals,
  );
  const dry =
    air.temperatureKelvin *
    (pressure / air.pressurePascals) ** (AIR_GAS_CONSTANT / AIR_CP);
  const liquidAt = (kelvin: number) =>
    air.mixingRatio - mixingRatio(saturationPressure(kelvin), pressure);

  if (liquidAt(dry) <= 0) return 0;

  let low = dry;
  let high = Math.max(air.temperatureKelvin, dry);

  // Warmer holds more: halve in on where the heat given back is the warming
  for (let step = 0; step < 20; step++) {
    const middle = (low + high) / 2;

    if (AIR_CP * (middle - dry) < LATENT_HEAT * liquidAt(middle)) low = middle;
    else high = middle;
  }

  return (
    (Math.max(liquidAt(low), 0) * pressure) /
    (AIR_GAS_CONSTANT * Math.max(low, 1))
  );
};

/** A vortex's cloud, across it. */
export type VortexCloud = {
  /** The light its cloud stops, summed over its section, square metres per metre */
  extinctionMeters: number;

  /** How wide the cloud is, its σ, metres */
  sigmaMeters: number;
};

/**
 * The cloud in a vortex's core.
 * @param air The air round it
 * @param circulation How strongly it turns, square metres per second
 * @param coreMeters Its core's radius
 * @returns What it stops of the light, and how wide it is
 * @example
 * ```tsx
 * import { moistAir } from "@aeronautic/core";
 * import { vortexCloud } from "@aeronautic/rotor/physics";
 *
 * console.log(vortexCloud(moistAir(0, 0.95), 18, 0.03));
 * ```
 */
export const vortexCloud = (
  air: MoistAir,
  circulation: number,
  coreMeters: number,
): VortexCloud => {
  const step = (CLOUD_CORES * coreMeters) / CLOUD_STEPS;
  let total = 0;
  let spread = 0;

  for (let index = 0; index < CLOUD_STEPS; index++) {
    const distance = (index + 0.5) * step;
    const water = condensed(
      air,
      corePressureDrop(
        circulation,
        coreMeters,
        distance,
        air.densityKilogramsPerCubicMeter,
      ),
    );

    // The pressure only rises outward: past the cloud's edge there is none
    if (water <= 0) break;

    const share =
      ((3 * water) / (2 * 1000 * DROPLET_METERS)) *
      2 *
      Math.PI *
      distance *
      step;

    total += share;
    spread += share * distance * distance;
  }

  return {
    extinctionMeters: total,
    sigmaMeters: total > 0 ? Math.sqrt(spread / total / 2) : coreMeters,
  };
};

/** How the vortices wind down under a hovering rotor. */
export type WakeGeometry = {
  /** How fast each contracts to 0.78 of the radius, per radian */
  contraction: number;

  /** How far it sinks a radian before the next blade passes, in radii */
  sinkBefore: number;

  /** And after */
  sinkAfter: number;
};

/**
 * The path of a tip's vortex under a hovering rotor, as Landgrebe measured it:
 * it sinks slowly until the next blade passes over, then faster.
 * @param input The rotor and its thrust
 * @param twistRadians How much less the tips are pitched than the roots
 * @returns The three numbers the path is drawn from
 * @example
 * ```tsx
 * import { wakeGeometry } from "@aeronautic/rotor/physics";
 *
 * const wake = wakeGeometry(
 *   {
 *     disc: { radiusMeters: 8.18, blades: 4, chordMeters: 0.53 },
 *     thrustNewtons: 78_450,
 *     rotorSpeedRadiansPerSecond: 27,
 *     densityKilogramsPerCubicMeter: 1.225,
 *   },
 *   0.31,
 * );
 *
 * console.log(wake.sinkAfter);
 * ```
 */
export const wakeGeometry = (
  {
    disc,
    thrustNewtons,
    rotorSpeedRadiansPerSecond,
    densityKilogramsPerCubicMeter,
  }: TipVortexInput,
  twistRadians: number,
): WakeGeometry => {
  const area = Math.PI * disc.radiusMeters ** 2;
  const tip = Math.max(rotorSpeedRadiansPerSecond * disc.radiusMeters, 1e-3);
  const coefficient =
    thrustNewtons / (densityKilogramsPerCubicMeter * area * tip * tip);
  const loading =
    (coefficient * Math.PI * disc.radiusMeters) /
    (disc.blades * disc.chordMeters);
  const twistDegrees = (-twistRadians * 180) / Math.PI;

  return {
    contraction: 0.145 + 27 * coefficient,
    sinkBefore: Math.max(0.25 * (loading + 0.001 * twistDegrees), 0),
    sinkAfter: (1.41 + 0.0141 * twistDegrees) * Math.sqrt(coefficient / 2),
  };
};
