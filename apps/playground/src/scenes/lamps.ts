import { Countermeasures } from "@aeronautic/countermeasures";
import { Lights } from "@aeronautic/lights";
import { buildJet } from "./aircraft";
import type { BuildScene } from "./types";

/** Every light on, in haze thick enough to show the beams. */
export const lights: BuildScene = ({ scene, camera }) => {
  const jet = buildJet();
  const lamps = new Lights({
    airframe: {
      navigation: [
        { side: "left", at: [-6, 0, 1] },
        { side: "right", at: [6, 0, 1] },
        { side: "aft", at: [0, 2.5, 5] },
      ],
      anticollision: [
        { at: [0, 2.7, 3.2], color: "red" },
        { at: [0, -0.9, 0], color: "white" },
      ],
      beams: [
        { at: [-1, -0.8, -4], lamp: "landing" },
        { at: [1, -0.8, -4], lamp: "taxi" },
      ],
    },
    air: { visibilityMeters: 2000 },
    look: { exposure: 1 },
    switches: { landing: true, taxi: true },
  });

  jet.add(lamps.group);
  scene.add(jet, lamps.volumes);
  camera.position.set(-14, 6, -22);
  camera.lookAt(0, 0, -5);

  return { seconds: 0.5 };
};

/** A program of flares, then chaff, a moment after they were let go. */
export const countermeasures: BuildScene = ({ scene, camera }) => {
  const jet = buildJet();
  const dispensers = new Countermeasures({
    airframe: { dispensers: [{ at: [-1, -0.6, 4] }, { at: [1, -0.6, 4] }] },
    flight: { airspeedMetersPerSecond: 200 },
    look: { exposure: 1 / 100 },
  });

  jet.add(dispensers.group);
  scene.add(jet);
  camera.position.set(-150, 15, 70);
  camera.lookAt(0, -5, 70);
  dispensers.fire();
  dispensers.fire({ payload: "chaff" });

  return { seconds: 1 };
};
