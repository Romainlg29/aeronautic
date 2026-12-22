import { Contrails } from "@aeronautic/contrails";
import { WingVapor } from "@aeronautic/wing-vapor";
import { Color } from "three";
import { buildJet } from "./aircraft";
import type { BuildScene } from "./types";

const SKY = new Color(0x3f6fa8);

/** A hard pull in damp air: the sheet over the wing, and the tips' vortices. */
export const wingVapor: BuildScene = async ({ scene, camera }) => {
  const jet = buildJet();
  const vapor = new WingVapor({
    object: jet,
    flight: { airspeedMetersPerSecond: 190, angleOfAttackRadians: 0.32 },
    air: { altitudeMeters: 300, relativeHumidity: 0.92 },
    look: { sunDirection: [5, 10, 5] },
  });

  await vapor.captureAsync(jet);
  scene.background = SKY;
  scene.add(jet, vapor.mesh);
  camera.position.set(-12, 9, 14);
  camera.lookAt(0, 0, 4);

  return { seconds: 0.5 };
};

/** Two engines' trails at the tropopause, laid along a turn. */
export const contrails: BuildScene = ({ scene, camera }) => {
  const jet = buildJet();
  const trails = new Contrails({
    object: jet,
    airframe: {
      engines: [
        [-3, 0, 5],
        [3, 0, 5],
      ],
    },
    flight: { airspeedMetersPerSecond: 250 },
    air: { altitudeMeters: 11_000, relativeHumidity: 0.66 },
    look: { sunDirection: [5, 10, 5] },
  });
  let heading = 0;

  scene.background = SKY;
  scene.add(jet, trails.mesh);

  return {
    seconds: 6,
    update: (deltaSeconds) => {
      heading += 0.06 * deltaSeconds;
      jet.rotation.y = heading;
      jet.translateZ(-250 * deltaSeconds);
      camera.position.copy(jet.position);
      camera.position.x -= 40;
      camera.position.y += 25;
      camera.position.z -= 60;
      camera.lookAt(jet.position.x, jet.position.y, jet.position.z + 120);
    },
  };
};
