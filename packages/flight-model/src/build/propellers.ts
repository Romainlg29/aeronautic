import type { Object3D, Vector3 } from "three";
import type { PropellerInput } from "../aircraftOptions";
import type { BladeLoads, BladeShape } from "../blades/bladeTypes";
import { propellerLoads } from "../blades/propellerLoads";
import type { AircraftPropeller, PropellerTable } from "../types";
import { placeInModel } from "./placeInModel";

// A propeller, worked out ahead of the stepping
// See docs/design/flight-model.md, "A propeller"

/** Its loads are for a speed at this share of the radius */
const LOADED_RADIUS = 0.75;

const PITCH_STEP = 0.07;
const INFLOW_STEPS = 30;
const MACHS = [0.4, 0.7, 0.8, 0.9, 1] as const;

/** The day the table is worked out on: only ratios are kept of it */
const DENSITY = 1.225;
const SOUND = 340;

/** Blades of aluminium, a tenth as thick as they are wide */
const BLADE_DENSITY = 2700;
const BLADE_THICKNESS = 0.1 * 0.7;

const FINEST_RADIANS = 0.24;
const COARSEST_RADIANS = 0.85;

/** A piston engine's: 0.27 kg a kilowatt hour */
const FUEL_KILOGRAMS_PER_JOULE = 7.6e-8;

/**
 * What the blades do at every pitch, inflow and tip speed, for air past them
 * at one, a density of one and a radius of one.
 */
const buildTable = (
  shape: BladeShape,
  finest: number,
  coarsest: number,
): PropellerTable => {
  const pitches = Math.max(Math.ceil((coarsest - finest) / PITCH_STEP) + 1, 2);
  const pitchStep = Math.max((coarsest - finest) / (pitches - 1), 0.01);

  // Edge on it is all inflow, which no blade element answers for
  const inflowStep = 1.48 / (INFLOW_STEPS - 1);
  const loads = new Float64Array(pitches * INFLOW_STEPS * MACHS.length * 2);
  const made: BladeLoads = { thrustNewtons: 0, torqueNewtonMeters: 0 };
  const radius = shape.radiusMeters;
  let to = 0;

  for (let pitch = 0; pitch < pitches; pitch++) {
    for (let inflow = 0; inflow < INFLOW_STEPS; inflow++) {
      const rise = LOADED_RADIUS * Math.tan(inflow * inflowStep);

      for (const mach of MACHS) {
        const tip = (mach * SOUND) / Math.sqrt(1 + rise * rise);
        const forward = tip * rise;
        const around = LOADED_RADIUS * tip;
        const pressure =
          DENSITY * (forward * forward + around * around) * radius * radius;

        propellerLoads(
          shape,
          {
            bladePitchRadians: finest + pitch * pitchStep,
            rotorSpeedRadiansPerSecond: tip / radius,
            airspeedMetersPerSecond: forward,
            densityKilogramsPerCubicMeter: DENSITY,
            soundMetersPerSecond: SOUND,
          },
          made,
        );
        loads[to++] = made.thrustNewtons / pressure;
        loads[to++] = made.torqueNewtonMeters / (pressure * radius);
      }
    }
  }

  return {
    finestRadians: finest,
    pitchStep,
    pitches,
    inflowStep,
    inflows: INFLOW_STEPS,
    machs: Float64Array.from(MACHS),
    loads,
  };
};

const pitchRange = ({
  bladePitchRadians: given = [FINEST_RADIANS, COARSEST_RADIANS],
}: PropellerInput): readonly [number, number] =>
  typeof given === "number" ? [given, given] : given;

/**
 * One propeller, from what was given.
 * @param input The propeller
 * @param object The model its node is in, if it is a node
 * @param toBody From the model's frame to the body's axes about the mass
 * @returns The propeller
 * @internal
 */
export const resolvePropeller = (
  input: PropellerInput,
  object: Object3D | null,
  toBody: (point: Vector3) => Vector3,
): AircraftPropeller => {
  const {
    radiusMeters,
    blades,
    chordMeters = 0.15 * radiusMeters,
    twistRadians = 0.45,
    rotorSpeedRadiansPerSecond,
  } = input;
  const rootMeters = 0.15 * radiusMeters;
  const [finest, coarsest] = pitchRange(input);
  const bladeKilograms =
    BLADE_DENSITY *
    BLADE_THICKNESS *
    chordMeters *
    chordMeters *
    (radiusMeters - rootMeters);

  return {
    at: toBody(placeInModel(input.at, object)).toArray(),
    radiusMeters,
    blades,
    turns: input.turns === "left" ? -1 : 1,
    rotorSpeedRadiansPerSecond,
    torqueNewtonMeters: input.maxPowerWatts / rotorSpeedRadiansPerSecond,
    ratedAltitudeMeters: Math.max(input.ratedAltitudeMeters ?? 0, 0),
    fuelKilogramsPerJoule:
      input.fuelKilogramsPerJoule ?? FUEL_KILOGRAMS_PER_JOULE,
    inertiaKilogramSquareMeters:
      (blades * bladeKilograms * radiusMeters * radiusMeters) / 3,
    finestRadians: finest,
    coarsestRadians: coarsest,
    table: buildTable(
      {
        radiusMeters,
        blades,
        chordMeters,
        rootMeters,
        twistRadians,
        zeroLiftRadians: 0.07,
      },
      finest,
      coarsest,
    ),
  };
};
