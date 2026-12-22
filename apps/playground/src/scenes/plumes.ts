import { AfterburnerBatch } from "@aeronautic/afterburner";
import { createVolumePass } from "@aeronautic/core";
import { buildJet } from "./aircraft";
import type { BuildScene } from "./types";

/** Jets side by side, from idle to full reheat, astern to the right. */
export const jets: BuildScene = ({ scene, camera }) => {
  const batch = new AfterburnerBatch({ preset: "afterburner" });

  for (const [index, throttle] of [0.6, 1, 1.05, 1.1].entries()) {
    const nozzle = batch.add({
      offset: { position: [0, 4.5 - index * 3, 0], direction: [1, 0, 0] },
      params: { nozzleRadiusMeters: 0.5 },
    });

    nozzle.throttle = throttle;
  }

  scene.add(batch.mesh);
  camera.position.set(7, 0, 22);
  camera.lookAt(7, 0, 0);

  return { seconds: 0.5 };
};

/** Two rockets, down low and near vacuum. */
export const rockets: BuildScene = ({ scene, camera }) => {
  const low = new AfterburnerBatch({ preset: "rocket-kerolox" });
  const high = new AfterburnerBatch({
    preset: "rocket-hydrolox",
    profile: { altitudeMeters: 30_000 },
  });

  low.add({ offset: { position: [-12, 14, 0], direction: [0, -1, 0] } });
  high.add({ offset: { position: [12, 14, 0], direction: [0, -1, 0] } });
  scene.add(low.mesh, high.mesh);
  camera.position.set(0, 0, 50);

  return { seconds: 0.5 };
};

/** A flame behind a tail, drawn at half resolution and laid over the frame. */
export const halfResolution: BuildScene = ({ scene, camera }) => {
  const pass = createVolumePass(scene, camera, { resolutionScale: 0.5 });
  const jet = buildJet();
  const batch = new AfterburnerBatch({
    preset: "afterburner",
    backdrop: pass.backdrop,
  });

  batch.add({
    object: jet,
    offset: { position: [0, 0, 5] },
    params: { nozzleRadiusMeters: 0.7 },
  }).throttle = 1.1;
  scene.add(jet);
  pass.scene.add(batch.mesh);
  camera.position.set(-9, 5, -4);
  camera.lookAt(0, 0, 7);

  return { seconds: 0.5, outputNode: pass.output };
};
