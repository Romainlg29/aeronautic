import { AfterburnerBatch } from "@aeronautic/afterburner";
import { createVolumePass } from "@aeronautic/core";
import { Light, Mesh, MeshStandardMaterial, PlaneGeometry } from "three";
import { buildJet, loadFighter } from "./aircraft";
import type { BuildScene } from "./types";

/** Jets side by side, from idle to full reheat, astern to the right. */
export const jets: BuildScene = ({ scene, camera }) => {
  const batch = new AfterburnerBatch({ preset: "afterburner" });

  for (const [index, throttle] of [0.6, 1, 1.05, 1.1].entries()) {
    const nozzle = batch.add({
      offset: { position: [0, 4.5 - index * 3, 0], direction: [1, 0, 0] },
      nozzleRadiusMeters: 0.5,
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
    altitudeMeters: 30_000,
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
    nozzleRadiusMeters: 0.7,
  }).throttle = 1.1;
  scene.add(jet);
  pass.scene.add(batch.mesh);
  camera.position.set(-9, 5, -4);
  camera.lookAt(0, 0, 7);

  return { seconds: 0.5, outputNode: pass.output };
};

/** A low pass at dusk, both burners lit: their light on the tail and the sea. */
export const plumeLight: BuildScene = async ({ scene, camera }) => {
  const fighter = await loadFighter();
  const batch = new AfterburnerBatch({ preset: "afterburner" });
  const sea = new Mesh(
    new PlaneGeometry(2_000, 2_000),
    new MeshStandardMaterial({ color: 0x0c2a44, roughness: 0.2 }),
  );

  // The sun has set: the context's lights, all but out
  for (const light of scene.children) {
    if (light instanceof Light) light.intensity *= 0.12;
  }

  sea.rotation.x = -Math.PI / 2;
  sea.position.y = -4;
  scene.add(sea, fighter.scene, batch.mesh);

  for (const name of ["FX_Exhaust_L", "FX_Exhaust_R"]) {
    batch.add({
      object: fighter.node(name),
      offset: { position: [0, 0, 0.08], direction: [0, 0, -1] },
      nozzleRadiusMeters: 0.29,
      nozzleAspect: 1.67,
    });
  }

  camera.position.set(-11, 9, 21);
  camera.lookAt(0, -2.5, 8);

  return { seconds: 0.5 };
};
