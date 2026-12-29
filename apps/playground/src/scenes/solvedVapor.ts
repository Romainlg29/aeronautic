import { readCapture } from "@aeronautic/core";
import { capturedLift, readFlightData } from "@aeronautic/flight-model";
import { WingVapor } from "@aeronautic/wing-vapor";
import { Color } from "three";
import { loadFighter } from "./aircraft";
import type { BuildScene } from "./types";

const readBytes = async (name: string) => {
  const response = await fetch(`${import.meta.env.BASE_URL}${name}`);

  return response.arrayBuffer();
};

/** Stick right on the captured fighter: the left wing, its elevon down, fogs more. */
export const solvedVapor: BuildScene = async ({ scene, camera }) => {
  const [fighter, shape, flight] = await Promise.all([
    loadFighter(),
    readBytes("fighter.shape"),
    readBytes("fighter.flight"),
  ]);
  const vapor = new WingVapor({
    object: fighter.scene,
    capture: readCapture(shape),
    lift: capturedLift(readFlightData(flight)),
    airspeedMetersPerSecond: 230,
    angleOfAttackRadians: 0.13,
    altitudeMeters: 300,
    relativeHumidity: 0.88,
    sunDirection: [5, 10, 5],
    roll: 1,
  });

  scene.background = new Color(0x3f6fa8);
  scene.add(fighter.scene, vapor.mesh);
  camera.position.set(-3, 15, 17);
  camera.lookAt(0, 0, 3);

  return { seconds: 0.5 };
};
