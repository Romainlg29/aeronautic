import { Countermeasures } from "@aeronautic/countermeasures";
import { BulletImpacts, Gunfire } from "@aeronautic/gunfire";
import { Lights } from "@aeronautic/lights";
import { Color, Mesh, MeshStandardMaterial, PlaneGeometry } from "three";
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

/** Seconds the hits come at, the last just in. */
const HIT_SECONDS = [0, 0.6, 1.03];

/** Soil, water and metal by day, each hit at three ages: old, half gone, new. */
export const bulletImpacts: BuildScene = ({ scene, camera }) => {
  const impacts = new BulletImpacts();
  const surfaces = [
    { surface: "soil", color: 0x8a7352 },
    { surface: "water", color: 0x1d3f55 },
    { surface: "metal", color: 0x5c6166 },
  ] as const;
  let elapsedSeconds = 0;
  let next = 0;

  for (const [index, { color }] of surfaces.entries()) {
    const floor = new Mesh(
      new PlaneGeometry(7, 40),
      new MeshStandardMaterial({ color, roughness: 0.9 }),
    );

    floor.rotation.x = -Math.PI / 2;
    floor.position.x = (index - 1) * 7;
    scene.add(floor);
  }

  scene.background = new Color(0x6f9fd8);
  scene.add(impacts.group);
  camera.position.set(0, 4, 17.5);
  camera.lookAt(0, 1, 0);

  return {
    seconds: 1,
    update: (deltaSeconds) => {
      elapsedSeconds += deltaSeconds;

      while (elapsedSeconds > HIT_SECONDS[next]) {
        for (const [index, { surface }] of surfaces.entries()) {
          impacts.hit({
            surface,
            position: [(index - 1) * 7 + (next - 1) * 2.1, 0, 0],
            direction: [0.5, -0.6, 0],
          });
        }

        next++;
      }
    },
  };
};
