import { engineThrust, noThrust } from "../thrust";
import type { Aircraft, AircraftEngine } from "../types";
import type { Flow } from "./flow";
import {
  force,
  found,
  mass,
  moment,
  nozzleMoment,
  settings,
  thrusts,
} from "./loads";

/** An engine with nothing left to burn */
const OUT = noThrust();

/** What an engine runs in, written once a step */
const conditions = {
  throttle: 0,
  pressurePascals: 0,
  temperatureKelvin: 0,
  airspeedMetersPerSecond: 0,
  mach: 0,
};

/**
 * Work out every engine's thrust, into `thrusts`.
 * @param aircraft The aircraft
 * @param flow The air past it
 * @param throttle Where its engines have got to
 * @hot
 * @internal
 */
export const runEngines = (
  { engines }: Aircraft,
  flow: Flow,
  throttle: number,
) => {
  conditions.throttle = throttle;
  conditions.pressurePascals = flow.pressurePascals;
  conditions.temperatureKelvin = flow.temperatureKelvin;
  conditions.airspeedMetersPerSecond = flow.airspeedMetersPerSecond;
  conditions.mach = flow.mach;

  for (let index = 0; index < engines.length; index++) {
    const made = (thrusts[index] ??= noThrust());

    if (mass.fuelKilograms > 0) engineThrust(engines[index], conditions, made);
    else Object.assign(made, OUT);
  }
};

/**
 * Add one engine's push along where its nozzle points. Both axes share one
 * round limit, as a real nozzle's do.
 * @param engine The engine
 * @param grossNewtons What it pushes with
 * @hot
 */
const addNozzle = (engine: AircraftEngine, grossNewtons: number) => {
  const { pitch, yaw } = settings;
  const length = Math.max(Math.sqrt(pitch * pitch + yaw * yaw), 1);
  const up = Math.sin((engine.vectorPitchRadians * pitch) / length);
  const right = Math.sin((engine.vectorYawRadians * yaw) / length);
  const back = Math.sqrt(Math.max(1 - up * up - right * right, 0));
  const pushX = -grossNewtons * right;
  const pushY = -grossNewtons * up;
  const pushZ = -grossNewtons * back;
  const { at } = engine;

  force[0] += pushX;
  force[1] += pushY;
  force[2] += pushZ;
  nozzleMoment[0] += at[1] * pushZ - at[2] * pushY;
  nozzleMoment[1] += at[2] * pushX - at[0] * pushZ;
  nozzleMoment[2] += at[0] * pushY - at[1] * pushX;
};

/**
 * Add every engine's push. The air it swallowed was going past, so its ram
 * drag is taken along the wind.
 * @param aircraft The aircraft
 * @param flow The air past it
 * @hot
 * @internal
 */
export const addNozzles = ({ engines }: Aircraft, flow: Flow) => {
  const speed = flow.airspeedMetersPerSecond;

  found.thrust = 0;
  found.fuel = 0;
  nozzleMoment.fill(0);

  for (let index = 0; index < engines.length; index++) {
    const made = thrusts[index];
    const ram = speed > 1e-3 ? made.ramDragNewtons / speed : 0;

    addNozzle(engines[index], made.grossNewtons);
    force[0] += ram * flow.right;
    force[1] += ram * flow.up;
    force[2] += ram * flow.aft;
    found.thrust += made.grossNewtons - made.ramDragNewtons;
    found.fuel += made.fuelKilogramsPerSecond;
  }

  for (let axis = 0; axis < 3; axis++) moment[axis] += nozzleMoment[axis];
};
