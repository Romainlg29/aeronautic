import { STANDARD_GRAVITY } from "@aeronautic/core";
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
  moment,
  nozzleMoment,
  settings,
} from "./step/loads";
import { addWheels, ground, readGround } from "./step/ground";
import { groundTurn } from "./step/groundEffect";
import { moveAircraft, moveControls } from "./step/move";
import { runEngines } from "./step/nozzles";
import type { Aircraft } from "./types";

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
};

/**
 * Keep what pushes on it now, before the controls are tried.
 * @param aircraft The aircraft
 * @hot
 */
const keepLoads = (aircraft: Aircraft) => {
  const inertia = aircraft.inertiaKilogramSquareMeters;
  const { turnX, turnY, turnZ } = flow;

  pushed.right = force[0];
  pushed.up = force[1];
  pushed.aft = force[2];
  pushed.loadFactor = force[1] / (aircraft.massKilograms * STANDARD_GRAVITY);
  baseMoment.set(moment);
  gyroMoment[0] = (inertia[2] - inertia[1]) * turnY * turnZ;
  gyroMoment[1] = (inertia[0] - inertia[2]) * turnZ * turnX;
  gyroMoment[2] = (inertia[1] - inertia[0]) * turnX * turnY;
};

/**
 * Write what came of the step.
 * @param results Where to
 * @param to Where this aircraft's go
 * @hot
 */
const writeResults = (results: Float64Array, to: number) => {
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

  readFlow(state, at, air);
  readGround(slot);
  settings.groundTurn = groundTurn(
    aircraft,
    flow,
    ground.heightMeters,
    slot.results[slot.to + RESULT.lift],
  );
  runEngines(aircraft, flow, state[at + STATE.throttle]);
  carried.loads = slot.carried;
  forces(aircraft, flow, state, at);
  airMoment.set(moment);
  addWheels(aircraft, slot, air.groundFriction);
  keepLoads(aircraft);
  writeResults(slot.results, slot.to);

  wanted[0] = clamp(controls[from + CONTROL.pitch], -1, 1);
  wanted[1] = clamp(controls[from + CONTROL.yaw], -1, 1);
  wanted[2] = clamp(controls[from + CONTROL.roll], -1, 1);

  if (aircraft.control === "fly-by-wire") flyByWire(aircraft, state, at);

  moveAircraft(aircraft, state, at, deltaSeconds);
  moveControls(aircraft, slot, deltaSeconds);
};
