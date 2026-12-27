import { MissileSmoke } from "@aeronautic/contrails";
import { Damage, Explosions } from "@aeronautic/damage";
import { Color, Object3D } from "three";
import { buildJet } from "./aircraft";
import type { BuildScene } from "./types";

const EXPLODES_SECONDS = 1.6;

/**
 * Three effects at three depths: a missile's trail behind an explosion, and a
 * damaged jet's smoke in front of it. Each is made in the wrong order, so only
 * where they stand can put them right.
 */
export const together: BuildScene = ({ scene, camera }) => {
  const jet = buildJet();
  const damage = new Damage({
    airspeedMetersPerSecond: 60,
    points: [{ at: [0, 0.3, 5], fire: 0.6 }],
  });
  const blasts = new Explosions();
  const smoke = new MissileSmoke({
    altitudeMeters: 3_000,
    sunDirection: [5, 10, 5],
  });
  const missile = new Object3D();
  let elapsedSeconds = 0;

  jet.position.set(-14, -7, -45);
  jet.rotation.y = Math.PI / 2;
  jet.add(damage.group);
  missile.position.set(-420, 8, -260);
  missile.rotation.y = -Math.PI / 2;
  smoke.addMotor(missile, { burnSeconds: 3 });
  scene.background = new Color(0x3f6fa8);
  scene.add(jet, blasts.group, missile, smoke.mesh);
  camera.lookAt(0, 0, -1);

  return {
    seconds: 2.6,
    update: (deltaSeconds) => {
      const wasBefore = elapsedSeconds < EXPLODES_SECONDS;

      elapsedSeconds += deltaSeconds;
      missile.translateZ(-300 * deltaSeconds);

      if (wasBefore && elapsedSeconds >= EXPLODES_SECONDS) {
        blasts.explode({ position: [6, -4, -110], scale: 1.9, seed: 7 });
      }
    },
  };
};
