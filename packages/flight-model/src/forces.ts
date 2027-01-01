import { STATE } from "./stateLayout";
import type { Flow } from "./step/flow";
import { addCaptured } from "./step/captured";
import { turnFlow } from "./step/groundEffect";
import { force, found, moment, settings } from "./step/loads";
import { addNozzles } from "./step/nozzles";
import { addPropellers } from "./step/propellers";
import { addRotors } from "./step/rotors";
import { addSurfaces, atMach } from "./step/strips";
import type { Aircraft } from "./types";

/** A body across the wind */
const BODY_CROSSFLOW = 0.8;

/** How much of Munk's moment a real body turns with */
const MUNK_SHARE = 0.85;

/**
 * Add the body: friction and waves along the wind, and the wind across it.
 * @param aircraft The aircraft
 * @param flow The air past it
 * @param dirtySquareMeters The drag of whatever is hanging out of it
 * @hot
 */
const addBody = (aircraft: Aircraft, flow: Flow, dirtySquareMeters: number) => {
  const half = flow.densityKilogramsPerCubicMeter / 2;
  const parasite =
    half *
    flow.airspeedMetersPerSecond *
    (atMach(aircraft.dragAreaSquareMeters, flow.mach) + dirtySquareMeters);
  const sideways =
    half *
    Math.abs(flow.right) *
    flow.right *
    aircraft.sideAreaSquareMeters *
    BODY_CROSSFLOW;

  force[0] += parasite * flow.right + sideways;
  force[1] += parasite * flow.up;
  force[2] += parasite * flow.aft;

  // A long body turns broadside to the wind by itself, Munk's moment
  moment[1] +=
    aircraft.sideAreaAtMeters * sideways -
    2 *
      half *
      aircraft.bodyVolumeCubicMeters *
      MUNK_SHARE *
      flow.right *
      flow.aft;
};

/**
 * Split what the air alone pushes with across the wind and along it.
 * @param flow The air past it
 * @hot
 */
const findLift = (flow: Flow) => {
  const speed = flow.airspeedMetersPerSecond;
  const right = force[0];
  const up = force[1];
  const aft = force[2];
  const drag =
    speed > 1e-3
      ? (right * flow.right + up * flow.up + aft * flow.aft) / speed
      : 0;
  const total = right * right + up * up + aft * aft;

  found.drag = drag;
  found.lift = Math.sqrt(Math.max(total - drag * drag, 0)) * Math.sign(up || 1);
};

/**
 * Everything pushing on an aircraft but its weight, into `force`, `moment`
 * and `found`. The engines' thrust is read from `thrusts`.
 * @param aircraft The aircraft
 * @param flow The air past it
 * @param state Its state, for its controls
 * @param at Where its state starts
 * @hot
 * @internal
 */
export const forces = (
  aircraft: Aircraft,
  flow: Flow,
  state: Float64Array,
  at: number,
) => {
  settings.pitch = state[at + STATE.pitch];
  settings.roll = state[at + STATE.roll];
  settings.yaw = state[at + STATE.yaw];
  settings.flaps = state[at + STATE.flaps];
  settings.gear = state[at + STATE.gear];
  force.fill(0);
  moment.fill(0);

  const dirtySquareMeters =
    aircraft.gearDragSquareMeters * settings.gear +
    aircraft.airbrakeDragSquareMeters * state[at + STATE.airbrake] +
    aircraft.flapDragSquareMeters * settings.flaps;

  const turned = settings.groundTurn;

  if (turned !== 0) turnFlow(flow, turned);

  if (aircraft.captured) {
    addCaptured(aircraft.captured, flow, dirtySquareMeters);
  } else {
    addSurfaces(aircraft, flow);
    addBody(aircraft, flow, dirtySquareMeters);
  }

  if (turned !== 0) turnFlow(flow, -turned);

  findLift(flow);
  addNozzles(aircraft, flow);
  addPropellers(aircraft, flow);
  addRotors(aircraft);
};
