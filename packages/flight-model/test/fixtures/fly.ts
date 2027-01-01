import { Object3D, Vector3 } from "three";
import type { FlightModel, PilotInput } from "../../src/FlightModel";

const FRAMES_PER_SECOND = 60;
const DEGREES = 180 / Math.PI;

/**
 * Fly on with the controls held.
 * @param simulation What flies
 * @param seconds How long for
 * @param input The controls
 */
export const fly = (
  simulation: FlightModel,
  seconds: number,
  input: Partial<PilotInput> = {},
) => {
  simulation.input(input);

  for (let frame = 0; frame < seconds * FRAMES_PER_SECOND; frame++) {
    simulation.update(1 / FRAMES_PER_SECOND);
  }
};

/**
 * Where an aircraft is and points.
 * @param simulation What flies
 * @returns Its position in the world, and its angles, degrees: nose right of
 *   -z, nose up and right wing down
 */
export const whereabouts = (simulation: FlightModel) => {
  const body = new Object3D();

  simulation.pose(body);

  const nose = new Vector3(0, 0, -1).applyQuaternion(body.quaternion);
  const right = new Vector3(1, 0, 0).applyQuaternion(body.quaternion);

  return {
    position: body.position,
    heading: Math.atan2(nose.x, -nose.z) * DEGREES,
    pitch: Math.asin(nose.y) * DEGREES,
    bank: -Math.asin(right.y) * DEGREES,
  };
};

/**
 * What a propeller or a rotor does.
 * @param simulation What flies
 * @param index Which propeller
 * @returns Its numbers
 */
export const bladesOf = (simulation: FlightModel, index = 0) => {
  const blades = {
    rotorSpeedRadiansPerSecond: 0,
    bladePitchRadians: 0,
    thrustNewtons: 0,
    shaftPowerWatts: 0,
  };

  simulation.writeBlades(blades, index);

  return blades;
};
