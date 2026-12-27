import { Countermeasures } from "@aeronautic/countermeasures";
import { Gunfire } from "@aeronautic/gunfire";
import { Lights } from "@aeronautic/lights";
import { buildJet } from "./aircraft";
import type { BuildScene } from "./types";

/** Every light on, in haze thick enough to show the beams. */
export const lights: BuildScene = ({ scene, camera }) => {
  const jet = buildJet();
  const lamps = new Lights({
    navigationLights: [
      { side: "left", at: [-6, 0, 1] },
      { side: "right", at: [6, 0, 1] },
      { side: "aft", at: [0, 2.5, 5] },
    ],
    antiCollisionLights: [
      { at: [0, 2.7, 3.2], color: "red" },
      { at: [0, -0.9, 0], color: "white" },
    ],
    landingLights: [
      { at: [-1, -0.8, -4], lamp: "landing" },
      { at: [1, -0.8, -4], lamp: "taxi" },
    ],
    visibilityMeters: 2000,
    exposure: 1,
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
    dispensers: [{ at: [-1, -0.6, 4] }, { at: [1, -0.6, 4] }],
    airspeedMetersPerSecond: 200,
    exposure: 1 / 100,
  });

  jet.add(dispensers.group);
  scene.add(jet);
  camera.position.set(-150, 15, 70);
  camera.lookAt(0, -5, 70);
  dispensers.fire();
  dispensers.fire({ payload: "chaff" });

  return { seconds: 1 };
};

/** A gun a second into a burst: its flash, its tracers and its smoke. */
export const gunfire: BuildScene = ({ scene, camera }) => {
  const jet = buildJet();
  const guns = new Gunfire({
    muzzles: [{ at: [1.2, 0.3, -4] }],
    airspeedMetersPerSecond: 200,
    exposure: 1 / 100,
    sunIntensity: 1,
    skyIntensity: 0.4,

    // Lit all through the frame, whichever moment of the burst it falls on
    flashSeconds: 0.03,
  });

  jet.add(guns.group);
  scene.add(jet);
  camera.position.set(16, 6, 24);
  camera.lookAt(2, 0, -25);
  guns.start();

  return { seconds: 1 };
};
