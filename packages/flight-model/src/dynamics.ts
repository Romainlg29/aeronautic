import { STANDARD_GRAVITY } from "@aeronautic/core";
import { LOAD } from "./capture/additions";
import { forces } from "./forces";
import { clamp } from "./regime";
import { CONTROL, RESULT, STATE, type Air } from "./stateLayout";
import { flow, readFlow } from "./step/flow";
import {
  airMoment,
  baseMoment,
  flyByWire,
  gyroMoment,
  pushed,
  wanted,
} from "./step/flyByWire";
import {
  carried,
  force,
  found,
  mass,
  moment,
  nozzleMoment,
  settings,
} from "./step/loads";
import { addWheels, ground, readGround } from "./step/ground";
import { groundTurn } from "./step/groundEffect";
import type { Gusts } from "./step/gusts";
import { moveAircraft, moveControls } from "./step/move";
import { runEngines } from "./step/nozzles";
import { writeBlades } from "./step/blades";
import { holdAttitude } from "./step/holdAttitude";
import { runPropellers } from "./step/propellers";
import { runRotors } from "./step/rotors";
import { addScrapes } from "./step/scrape";
import type { Aircraft, BodyContacts } from "./types";

/**
 * Where one aircraft's numbers are. Every aircraft's are in the same arrays,
 * so a worker and the page can share them.
 * @internal
 */
export type AircraftSlot = {
  /** Every aircraft's state, written in place, and where this one's starts */
  state: Float64Array;
  at: number;

  /** What each is told */
  controls: Float64Array;
  from: number;

  /** What came of the step, written */
  results: Float64Array;
  to: number;

  /** What it carries, added up by `sumLoads` */
  carried: Float64Array | null;

  /** What of its skin the ground can touch, or null */
  contacts: BodyContacts | null;

  /** The rough air it is in */
  gusts: Gusts;
};

/**
 * Keep what pushes on it now, before the controls are tried.
 * @hot
 */
const keepLoads = () => {
  const { inertia } = mass;
  const { turnX, turnY, turnZ } = flow;

  pushed.right = force[0];
  pushed.up = force[1];
  pushed.aft = force[2];
  pushed.loadFactor = force[1] / (mass.kilograms * STANDARD_GRAVITY);
  baseMoment.set(moment);

  // About the middle of all its mass, and not of the clean aircraft's
  if (mass.isOffset) {
    const { offset } = mass;

    baseMoment[0] -= offset[1] * force[2] - offset[2] * force[1];
    baseMoment[1] -= offset[2] * force[0] - offset[0] * force[2];
    baseMoment[2] -= offset[0] * force[1] - offset[1] * force[0];
  }

  gyroMoment[0] = (inertia[2] - inertia[1]) * turnY * turnZ;
  gyroMoment[1] = (inertia[0] - inertia[2]) * turnZ * turnX;
  gyroMoment[2] = (inertia[1] - inertia[0]) * turnX * turnY;
};

/**
 * Add what it carries to `mass`, and find the middle of both.
 * @param loads What it carries, added up
 * @hot
 */
const weighLoads = (loads: Float64Array) => {
  const { inertia, offset } = mass;

  mass.kilograms += loads[LOAD.mass];

  for (let axis = 0; axis < 3; axis++) {
    offset[axis] = loads[LOAD.massAt + axis] / mass.kilograms;
  }

  for (let axis = 0; axis < 3; axis++) {
    const one = offset[(axis + 1) % 3];
    const two = offset[(axis + 2) % 3];

    inertia[axis] +=
      loads[LOAD.inertia + axis] - mass.kilograms * (one * one + two * two);
  }
};

/**
 * Weigh an aircraft, into `mass`.
 * @param aircraft The aircraft
 * @param burned The fuel it has burned, kilograms
 * @param loads What it carries, added up
 * @hot
 */
const weigh = (
  aircraft: Aircraft,
  burned: number,
  loads: Float64Array | null,
) => {
  const { fuelKilograms, massKilograms } = aircraft;

  mass.fuelKilograms =
    fuelKilograms === null ? Infinity : Math.max(fuelKilograms - burned, 0);
  mass.kilograms =
    fuelKilograms === null
      ? massKilograms
      : massKilograms - fuelKilograms + mass.fuelKilograms;

  for (let axis = 0; axis < 3; axis++) {
    mass.inertia[axis] =
      (aircraft.inertiaKilogramSquareMeters[axis] * mass.kilograms) /
      massKilograms;
  }

  mass.isOffset = loads !== null && loads[LOAD.mass] > 0;
  if (loads !== null && mass.isOffset) weighLoads(loads);
};

/**
 * Write what came of the step.
 * @param slot Where to, and the gusts it is in
 * @hot
 */
const writeResults = ({ results, to, gusts }: AircraftSlot) => {
  results[to + RESULT.airspeed] = flow.airspeedMetersPerSecond;
  results[to + RESULT.angleOfAttack] = flow.angleOfAttackRadians;
  results[to + RESULT.sideslip] = flow.sideslipRadians;
  results[to + RESULT.loadFactor] = pushed.loadFactor;
  results[to + RESULT.lift] = found.lift;
  results[to + RESULT.drag] = found.drag;
  results[to + RESULT.thrust] = found.thrust;
  results[to + RESULT.fuelFlow] = found.fuel;
  results[to + RESULT.mach] = flow.mach;
  results[to + RESULT.height] = ground.heightMeters;
  results[to + RESULT.wheelsOnGround] = ground.wheelsDown;
  results[to + RESULT.mass] = mass.kilograms;
  results[to + RESULT.fuel] = mass.fuelKilograms;
  results[to + RESULT.gustRight] = gusts.velocity[0];
  results[to + RESULT.gustUp] = gusts.velocity[1];
  writeBlades(results, to);
  results.set(moment, to + RESULT.moment);
  results.set(nozzleMoment, to + RESULT.nozzleMoment);
};

/**
 * Fly one aircraft on by one step, a four-hundredth to a hundred-and-twentieth
 * of a second. `FlightModel` cuts frames into them.
 * @param aircraft The aircraft
 * @param slot Its state, what it is told and where the results go
 * @param air The day
 * @param deltaSeconds How long the step is
 * @hot
 * @internal
 */
export const stepAircraft = (
  aircraft: Aircraft,
  slot: AircraftSlot,
  air: Air,
  deltaSeconds: number,
) => {
  const { state, at, controls, from } = slot;

  weigh(aircraft, state[at + STATE.burned], slot.carried);
  readFlow(state, at, air, slot.gusts.velocity);
  readGround(slot);
  slot.gusts.step(
    air.gustMetersPerSecond,
    Math.min(ground.heightMeters, state[at + 1] - air.seaLevelY),
    deltaSeconds,
  );
  settings.groundTurn = groundTurn(
    aircraft,
    flow,
    ground.heightMeters,
    slot.results[slot.to + RESULT.lift],
  );
  runEngines(aircraft, flow, state[at + STATE.throttle]);
  runPropellers(aircraft, flow, slot, deltaSeconds);
  runRotors(aircraft, flow, slot, deltaSeconds);
  carried.loads = slot.carried;
  forces(aircraft, flow, state, at);
  airMoment.set(moment);
  addWheels(aircraft, slot, air.groundFriction);
  addScrapes(slot.contacts, slot, air.groundFriction, deltaSeconds);
  keepLoads();
  writeResults(slot);

  wanted[0] = clamp(controls[from + CONTROL.pitch], -1, 1);
  wanted[1] = clamp(controls[from + CONTROL.yaw], -1, 1);
  wanted[2] = clamp(controls[from + CONTROL.roll], -1, 1);

  state[at + STATE.burned] += found.fuel * deltaSeconds;

  if (aircraft.control === "fly-by-wire") {
    if (aircraft.rotors) holdAttitude(aircraft.rotors, state, at, deltaSeconds);
    else flyByWire(aircraft, state, at);
  }

  moveAircraft(state, at, deltaSeconds);
  moveControls(aircraft, slot, deltaSeconds);
};
