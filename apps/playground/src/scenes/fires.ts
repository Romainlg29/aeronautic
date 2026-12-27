import { Damage, Explosions } from "@aeronautic/damage";
import { Color } from "three";
import { buildJet } from "./aircraft";
import type { BuildScene } from "./types";

/** Seconds from one explosion to the next, the last just gone off. */
const LATER_SECONDS = [0, 1.4, 3, 3.45];

/** One explosion at four ages: the smoke, the embers, the fireball, the flash. */
export const explosions: BuildScene = ({ scene, camera }) => {
  const blasts = new Explosions();
  let elapsedSeconds = 0;
  let next = 0;

  scene.background = new Color(0x6f9fd8);
  scene.add(blasts.group);
  camera.position.set(0, 6, 125);
  camera.lookAt(0, 6, 0);

  return {
    seconds: 3.5,
    update: (deltaSeconds) => {
      elapsedSeconds += deltaSeconds;

      while (elapsedSeconds > LATER_SECONDS[next]) {
        blasts.explode({ position: [-54 + next * 36, 0, 0], seed: 7 });
        next++;
      }
    },
  };
};

/** One engine burning, and the other smoking. */
export const damage: BuildScene = ({ scene, camera }) => {
  const jet = buildJet();
  const hits = new Damage({
    points: [
      { at: [0, 0.3, 5], fire: 1 },
      { at: [-4, 0.1, 1.5], smoke: 0.6, radiusMeters: 0.3 },
    ],
  });

  scene.background = new Color(0x6f9fd8);
  jet.add(hits.group);
  scene.add(jet);
  camera.position.set(-26, 9, -8);
  camera.lookAt(0, 0, 9);

  return { seconds: 2 };
};
