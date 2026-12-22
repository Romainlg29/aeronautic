import { SEA_LEVEL_PASCALS, SEA_LEVEL_KELVIN } from "@aeronautic/core";
import { type Object3D, Vector3 } from "three";
import type { EngineInput } from "../aircraftOptions";
import { breathesAir, settingsThrust, noThrust } from "../thrust";
import type { AircraftEngine } from "../types";

/**
 * One engine, from what was given.
 * @param input The engine
 * @param object The model its node is in, if it is a node
 * @param toBody From the model's frame to the body's axes about the mass
 * @returns The engine
 * @internal
 */
export const resolveEngine = (
  input: EngineInput,
  object: Object3D | null,
  toBody: (point: Vector3) => Vector3,
): AircraftEngine => {
  const { settings, at } = input;
  const breathes = breathesAir(settings);
  const point = new Vector3();

  if ("isObject3D" in at) {
    at.updateWorldMatrix(true, false);
    point.setFromMatrixPosition(at.matrixWorld);
    object?.updateWorldMatrix(true, false);
    object?.worldToLocal(point);
  } else {
    point.fromArray(at);
  }

  toBody(point);

  const standing = (throttle: number) =>
    settingsThrust(
      settings,
      breathes,
      {
        throttle,
        pressurePascals: SEA_LEVEL_PASCALS,
        temperatureKelvin: SEA_LEVEL_KELVIN,
        airspeedMetersPerSecond: 0,
        mach: 0,
      },
      noThrust(),
    ).grossNewtons;

  const { maxThrustNewtons: maxNewtons, dryThrustNewtons: dryNewtons } = input;
  const scale = (rated: number | undefined, throttle: number) =>
    rated === undefined ? undefined : rated / Math.max(standing(throttle), 1);

  const reheat = scale(maxNewtons, 1.1);
  const dry = scale(dryNewtons, 1);

  // Only the numbers, so that an AfterburnerParams and its Color can be given
  return {
    settings: {
      nozzleRadiusMeters: settings.nozzleRadiusMeters,
      exitMach: settings.exitMach,
      pressureRatio: settings.pressureRatio,
      exitTemperatureKelvin: settings.exitTemperatureKelvin,
      dryTemperatureKelvin: settings.dryTemperatureKelvin,
      gamma: settings.gamma,
      molarMassGramsPerMole: settings.molarMassGramsPerMole,
      designTemperatureKelvin: settings.designTemperatureKelvin,
    },
    breathes,
    at: [point.x, point.y, point.z],
    vectorPitchRadians: Math.abs(input.vectoring?.pitchRadians ?? 0),
    vectorYawRadians: Math.abs(input.vectoring?.yawRadians ?? 0),
    dryScale: dry ?? reheat ?? 1,
    reheatScale: reheat ?? dry ?? 1,
  };
};
