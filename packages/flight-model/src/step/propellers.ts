import {
  AIR_GAS_CONSTANT,
  SEA_LEVEL_KELVIN,
  SEA_LEVEL_PASCALS,
  standardAtmosphere,
} from "@aeronautic/core";
import { clamp } from "../regime";
import { BLADES, STATE } from "../stateLayout";
import type { Aircraft, AircraftPropeller, PropellerTable } from "../types";
import { bladeWork } from "./blades";
import type { Flow } from "./flow";
import { force, found, mass, moment } from "./loads";

// The propellers, and the engines that turn them
// See docs/design/flight-model.md, "A propeller"

const LOADED_RADIUS = 0.75;

/** An idling engine's torque, and what a dead one drags with, over its rated */
const IDLE = 0.08;
const DEAD = -0.06;

const SEA_LEVEL_DENSITY =
  SEA_LEVEL_PASCALS / (AIR_GAS_CONSTANT * SEA_LEVEL_KELVIN);

/** What a piston engine spends on itself, over what it burns at sea level */
const FRICTION = 0.117;

/** The governor: how fast it coarsens the blades for running fast, and at most */
const GOVERNOR_GAIN = 1;
const FASTEST_PITCH = 0.25;
const SETTLING_HALVINGS = 16;

/** The one read off a table, over ρV²R² and ρV²R³ */
const read = { thrust: 0, torque: 0 };

/** What one propeller does now */
const made = { thrust: 0, torque: 0 };

/** The three steps a reading is between, and how far on */
const along = {
  pitch: 0,
  pitchShare: 0,
  inflow: 0,
  inflowShare: 0,
  mach: 0,
  machShare: 0,
};

/** @hot */
const findPlace = (
  table: PropellerTable,
  pitch: number,
  inflow: number,
  mach: number,
) => {
  const pitchAt = clamp(
    (pitch - table.finestRadians) / table.pitchStep,
    0,
    table.pitches - 1,
  );
  const inflowAt = clamp(inflow / table.inflowStep, 0, table.inflows - 1);
  const { machs } = table;
  let step = 0;

  while (step < machs.length - 2 && machs[step + 1] <= mach) step++;

  along.pitch = Math.min(Math.floor(pitchAt), table.pitches - 2);
  along.pitchShare = pitchAt - along.pitch;
  along.inflow = Math.min(Math.floor(inflowAt), table.inflows - 2);
  along.inflowShare = inflowAt - along.inflow;
  along.mach = step;
  along.machShare = clamp(
    (mach - machs[step]) / (machs[step + 1] - machs[step]),
    0,
    1,
  );
};

/** Read a table between its eight nearest entries, into `read`. @hot */
const readTable = (table: PropellerTable) => {
  const wide = table.machs.length;

  read.thrust = 0;
  read.torque = 0;

  for (let corner = 0; corner < 8; corner++) {
    const pitch = corner & 1;
    const inflow = (corner >> 1) & 1;
    const mach = corner >> 2;
    const weight =
      (pitch === 1 ? along.pitchShare : 1 - along.pitchShare) *
      (inflow === 1 ? along.inflowShare : 1 - along.inflowShare) *
      (mach === 1 ? along.machShare : 1 - along.machShare);
    const entry =
      2 *
      (((along.pitch + pitch) * table.inflows + along.inflow + inflow) * wide +
        along.mach +
        mach);

    read.thrust += weight * table.loads[entry];
    read.torque += weight * table.loads[entry + 1];
  }
};

/**
 * Work out what a propeller's blades do, into `made`.
 * @param propeller The propeller
 * @param flow The air past the aircraft
 * @param pitch Its blades' pitch, radians
 * @param share How fast it turns, over its rated speed
 * @hot
 */
const turnBlades = (
  propeller: AircraftPropeller,
  flow: Flow,
  pitch: number,
  share: number,
) => {
  const { at, radiusMeters: radius, table } = propeller;

  // The air at the hub, which the aircraft's own turn moves too
  const through = Math.max(
    flow.aft - flow.turnX * at[1] + flow.turnY * at[0],
    0,
  );
  const tip = share * propeller.rotorSpeedRadiansPerSecond * radius;
  const around = LOADED_RADIUS * tip;
  const sound =
    flow.mach > 1e-6
      ? flow.airspeedMetersPerSecond / flow.mach
      : 20.05 * Math.sqrt(flow.temperatureKelvin);

  findPlace(
    table,
    pitch,
    Math.atan2(through, around),
    Math.sqrt(through * through + tip * tip) / sound,
  );
  readTable(table);

  const pressure =
    flow.densityKilogramsPerCubicMeter *
    (through * through + around * around) *
    radius *
    radius;

  made.thrust = read.thrust * pressure;
  made.torque = read.torque * pressure * radius;
};

/**
 * What an engine turns its propeller with.
 * @param propeller The propeller
 * @param flow The air it breathes
 * @param throttle 0 to 1
 * @returns Newton metres
 * @hot
 */
const engineTorque = (
  propeller: AircraftPropeller,
  flow: Flow,
  throttle: number,
): number => {
  if (mass.fuelKilograms <= 0) return DEAD * propeller.torqueNewtonMeters;

  // Gagg and Ferrar's: the air it breathes, less its own friction
  const rated =
    propeller.ratedAltitudeMeters > 0
      ? standardAtmosphere(propeller.ratedAltitudeMeters)
      : null;
  const full = rated
    ? rated.pressurePascals / (AIR_GAS_CONSTANT * rated.temperatureKelvin)
    : SEA_LEVEL_DENSITY;
  const breathed = Math.min(flow.densityKilogramsPerCubicMeter / full, 1.1);
  const kept = Math.max((breathed - FRICTION) / (1 - FRICTION), 0);

  return (
    propeller.torqueNewtonMeters *
    kept *
    (IDLE + (1 - IDLE) * clamp(throttle, 0, 1))
  );
};

/** Pitch the blades to take what the engine gives, as they are put there. @hot */
const settlePitch = (
  propeller: AircraftPropeller,
  flow: Flow,
  torque: number,
  share: number,
): number => {
  let finest = propeller.finestRadians;
  let coarsest = propeller.coarsestRadians;

  for (let step = 0; step < SETTLING_HALVINGS; step++) {
    const middle = (finest + coarsest) / 2;

    turnBlades(propeller, flow, middle, share);
    if (made.torque < torque) finest = middle;
    else coarsest = middle;
  }

  return (finest + coarsest) / 2;
};

/**
 * Run the propellers for a step, into `bladeWork`, and spin them on. All of
 * an aircraft's turn alike: at one share of their speed, and one pitch.
 * @param aircraft The aircraft
 * @param flow The air past it
 * @param slot Its state
 * @param deltaSeconds How long the step is
 * @hot
 * @internal
 */
export const runPropellers = (
  { propellers }: Aircraft,
  flow: Flow,
  { state, at }: { state: Float64Array; at: number },
  deltaSeconds: number,
) => {
  // The last aircraft stepped left its own there
  bladeWork.fill(0);

  if (propellers.length === 0) return;

  const throttle = state[at + STATE.throttle];
  const share = state[at + STATE.rotorShare];
  const first = propellers[0];

  if (state[at + STATE.bladePitch] === 0) {
    state[at + STATE.bladePitch] = settlePitch(
      first,
      flow,
      engineTorque(first, flow, throttle),
      share,
    );
  }

  const pitch = state[at + STATE.bladePitch];
  let left = 0;
  let inertia = 0;

  for (let index = 0; index < propellers.length; index++) {
    const propeller = propellers[index];
    const speed = share * propeller.rotorSpeedRadiansPerSecond;
    const torque = engineTorque(propeller, flow, throttle);
    const to = index * BLADES.stride;

    turnBlades(propeller, flow, pitch, share);
    bladeWork[to + BLADES.rotorSpeed] = speed;
    bladeWork[to + BLADES.pitch] = pitch;
    bladeWork[to + BLADES.thrust] = made.thrust;
    bladeWork[to + BLADES.power] = torque * speed;
    left += torque - made.torque;
    inertia +=
      propeller.inertiaKilogramSquareMeters *
      propeller.rotorSpeedRadiansPerSecond;
  }

  state[at + STATE.rotorShare] = clamp(
    share + (left / inertia) * deltaSeconds,
    0,
    1.5,
  );
  state[at + STATE.bladePitch] = clamp(
    pitch +
      clamp(GOVERNOR_GAIN * (share - 1), -FASTEST_PITCH, FASTEST_PITCH) *
        deltaSeconds,
    first.finestRadians,
    first.coarsestRadians,
  );
};

/**
 * Add what the propellers pull with, the torque their engines hold them
 * against and how they resist being tipped over.
 * @param aircraft The aircraft
 * @param flow The air past it
 * @hot
 * @internal
 */
export const addPropellers = ({ propellers }: Aircraft, flow: Flow) => {
  for (let index = 0; index < propellers.length; index++) {
    const propeller = propellers[index];
    const { at, turns } = propeller;
    const from = index * BLADES.stride;
    const speed = bladeWork[from + BLADES.rotorSpeed];
    const thrust = bladeWork[from + BLADES.thrust];
    const power = bladeWork[from + BLADES.power];
    const spin = turns * propeller.inertiaKilogramSquareMeters * speed;

    force[2] -= thrust;
    moment[0] += spin * flow.turnY - at[1] * thrust;
    moment[1] += at[0] * thrust - spin * flow.turnX;
    moment[2] += speed > 1 ? (turns * power) / speed : 0;
    found.thrust += thrust;
    found.fuel += Math.max(power, 0) * propeller.fuelKilogramsPerJoule;
  }
};
