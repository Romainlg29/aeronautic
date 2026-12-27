import { Flight } from "@aeronautic/core";
import { Hud, hudPitchLadder, hudReadout, hudText } from "@aeronautic/hud";
import {
  BoxGeometry,
  Color,
  Group,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
} from "three";
import type { BuildScene } from "./types";

const HEIGHT_METERS = 1500;

/** A climbing turn from the pilot's eye, one post before the glass. */
export const hud: BuildScene = ({ scene, camera }) => {
  const jet = new Group();
  const flight = new Flight({
    airspeedMetersPerSecond: 220,
    altitudeMeters: HEIGHT_METERS,
    angleOfAttackRadians: 0.09,
    sideslipRadians: 0.02,
    loadFactor: 2.4,
    gear: 1,
  });
  const display = new Hud({
    flight,
    exposure: 1 / 8200,
    fieldCornerRadians: 0.08,
    glassCornerMeters: 0.03,
  });

  // Changed ones beside the defaults, and a horizon long enough to overflow
  display.addSymbol(hudPitchLadder({ horizonRadians: 0.2 }));
  display.addSymbol(
    hudReadout({ name: "loadFactor", chromaticity: [0.56, 0.43], boxed: true }),
  );
  display.addSymbol(
    hudText({
      text: "GEAR",
      position: [0.05, 0.12],
      scale: 1.5,
      lineWidthScale: 2,
      chromaticity: [0.64, 0.33],
    }),
  );

  const ground = new Mesh(
    new PlaneGeometry(2e6, 2e6),
    new MeshBasicMaterial({ color: 0x2c3a24 }),
  );
  const post = new Mesh(
    new BoxGeometry(0.004, 0.2, 0.004),
    new MeshBasicMaterial({ color: 0x111111 }),
  );

  ground.rotation.x = -Math.PI / 2;
  post.position.set(-0.03, 0, -0.2);
  jet.rotation.set(0.12, -0.6, -0.35, "YXZ");
  jet.position.y = HEIGHT_METERS;
  jet.add(display.group, post, camera);
  camera.position.set(0, 0, 0);
  camera.rotation.set(-0.09, 0, 0);
  camera.fov = 26;
  camera.far = 1e6;
  camera.updateProjectionMatrix();
  scene.background = new Color(0x3f6fa8);
  scene.add(jet, ground);

  return { seconds: 0.2 };
};
