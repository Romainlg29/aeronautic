import { Airframe, fighterControls } from "@aeronautic/controls";
import { Flight } from "@aeronautic/core";
import { Color } from "three";
import { loadFighter } from "./aircraft";
import type { BuildScene } from "./types";

/** The fighter's surfaces, brake and gear, held over. */
export const controls: BuildScene = async ({ scene, camera }) => {
  const fighter = await loadFighter();
  const flight = new Flight({ gear: 1 });
  const airframe = new Airframe(fighter.scene, {
    animations: fighter.animations,
    flight,
  });

  fighterControls(airframe);
  flight.set({ pitch: 0.8, roll: 0.6, yaw: 0.7, airbrake: 1, throttle: 1.1 });
  scene.background = new Color(0x55606e);
  scene.add(fighter.scene);
  camera.position.set(-11, 7, 14);
  camera.lookAt(0, 0, 2);

  return {
    seconds: 3,
    update: (deltaSeconds) => airframe.update(deltaSeconds),
  };
};
