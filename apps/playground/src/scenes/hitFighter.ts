import { readCapture } from "@aeronautic/core";
import { Damage, Explosions } from "@aeronautic/damage";
import { AnimationMixer, Color, Quaternion, Vector3 } from "three";
import { loadFighter } from "./aircraft";
import type { BuildScene } from "./types";

/** The fighter with its gear up, and its shape as `shape-capture` wrote it. */
const loadHitFighter = async () => {
  const [fighter, file] = await Promise.all([
    loadFighter(),
    fetch(`${import.meta.env.BASE_URL}fighter.shape`),
  ]);
  const retract = fighter.animations.find(
    ({ name }) => name === "ANIM_Gear_Retract",
  );

  if (retract) {
    const mixer = new AnimationMixer(fighter.scene);

    mixer.clipAction(retract).play();
    mixer.setTime(retract.duration - 1e-3);
  }

  return {
    model: fighter.scene,
    capture: readCapture(await file.arrayBuffer()),
  };
};

/** Smoke and fire along a wing, under the other and down the body. */
export const damageOnSkin: BuildScene = async ({ scene, camera }) => {
  const { model, capture } = await loadHitFighter();
  const hits = new Damage({
    capture,
    angleOfAttackRadians: 0.2,
    points: [
      { at: [-3, 0, -0.5], fire: 0.7, radiusMeters: 0.3 },
      { at: [3.2, -0.2, 0], smoke: 0.7, radiusMeters: 0.25 },
      { at: [-0.4, 0.4, -4], smoke: 0.8, radiusMeters: 0.25 },
    ],
  });

  scene.background = new Color(0x6f9fd8);
  model.rotation.x = 0.2;
  model.add(hits.group);
  scene.add(model);
  camera.position.set(-13, 8, -9);
  camera.lookAt(0, 0, 3);

  return { seconds: 2 };
};

/** The fighter blown up, its pieces coming off its wings and its body. */
export const aircraftExplosion: BuildScene = async ({ scene, camera }) => {
  const { model, capture } = await loadHitFighter();
  const blasts = new Explosions();
  let isWhole = true;

  scene.background = new Color(0x6f9fd8);
  model.quaternion.copy(
    new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), 0.5),
  );
  scene.add(model, blasts.group);
  camera.position.set(-30, 24, -34);
  camera.lookAt(0, 0, 0);

  return {
    seconds: 0.45,
    update: () => {
      if (!isWhole) return;

      isWhole = false;
      model.visible = false;
      blasts.explode({ aircraft: { object: model, capture }, seed: 7 });
    },
  };
};
