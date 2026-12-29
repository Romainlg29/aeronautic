import {
  BoxGeometry,
  CapsuleGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  type Vector3Tuple,
} from "three";
import { buildAircraft, measureShape } from "../../src/aircraft";
import type { AircraftOptions } from "../../src/aircraftOptions";

// A four-seater like a Cessna 182, of a few boxes: measured once, for every
// test

const material = new MeshBasicMaterial();
const model = new Group();

const add = (size: Vector3Tuple, at: Vector3Tuple) => {
  const part = new Mesh(new BoxGeometry(...size), material);

  part.position.set(...at);
  model.add(part);
};

const body = new Mesh(new CapsuleGeometry(0.6, 6.4, 8, 24), material);

body.rotation.x = Math.PI / 2;
body.position.set(0, -0.2, 1.4);
model.add(body);
add([11, 0.18, 1.48], [0, 0.5, 0.25]);
add([3.5, 0.08, 0.95], [0, 0, 4.9]);
add([0.09, 1.5, 1.1], [0, 1, 4.9]);
model.updateMatrixWorld();

const shape = measureShape(model);

/**
 * The four-seater: 1400 kg, 172 kW at 2400 turns a minute.
 * @param options What to change
 * @returns The aircraft
 */
export const lightAircraft = (options: Partial<AircraftOptions> = {}) =>
  buildAircraft(
    shape,
    {
      massKilograms: 1400,
      skinFriction: 0.006,
      leadingEdgeSharpness: 0,
      propellers: [
        {
          at: [0, -0.1, -2.4],
          radiusMeters: 1.04,
          blades: 2,
          maxPowerWatts: 172_000,
          rotorSpeedRadiansPerSecond: 251,
        },
      ],
      wheels: [
        { at: [0, -1.1, -1.4], radiusMeters: 0.2 },
        { at: [-1.3, -1.1, 0.45], radiusMeters: 0.2 },
        { at: [1.3, -1.1, 0.45], radiusMeters: 0.2 },
      ],
      limits: {
        maxLoadFactor: 3.8,
        minLoadFactor: -1.5,
        maxAngleOfAttackRadians: 0.26,
        rollRateRadiansPerSecond: 1,
      },
      ...options,
    },
    model,
  );
