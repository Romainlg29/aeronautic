import { Tires } from "@aeronautic/tires";
import {
  Color,
  Mesh,
  MeshStandardMaterial,
  PlaneGeometry,
  type PerspectiveCamera,
} from "three";
import { buildJet } from "./aircraft";
import type { BuildScene } from "./types";

const SKY = new Color(0x7f9fc0);
const SPEED_METERS_PER_SECOND = 70;

/** Seconds from the start to the touchdown. */
const APPROACH_SECONDS = 0.3;
const SINK_METERS_PER_SECOND = 2;

/** A jet coming down on a runway, touching it at z = 0. */
const land =
  (
    waterDepthMeters: number,
    seconds: number,
    placeCamera: (camera: PerspectiveCamera, jetMeters: number) => void,
  ): BuildScene =>
  ({ scene, camera }) => {
    const jet = buildJet();
    const tires = new Tires({
      tires: [
        { at: [-1.6, -1.5, 1] },
        { at: [1.6, -1.5, 1] },
        { at: [0, -1.5, -6], radiusMeters: 0.38, loadNewtons: 15e3 },
      ],
      waterDepthMeters,
      sunDirection: [5, 10, 5],
    });
    const runway = new Mesh(
      new PlaneGeometry(400, 400),
      new MeshStandardMaterial({ color: 0x3a3d40, roughness: 0.9 }),
    );
    let elapsed = 0;

    runway.rotation.x = -Math.PI / 2;
    scene.background = SKY;
    jet.add(tires.group);
    scene.add(runway, jet);

    return {
      seconds,
      update: (deltaSeconds) => {
        elapsed += deltaSeconds;

        const height = Math.max(APPROACH_SECONDS - elapsed, 0);

        jet.position.set(
          0,
          1.88 + height * SINK_METERS_PER_SECOND,
          (APPROACH_SECONDS - elapsed) * SPEED_METERS_PER_SECOND,
        );
        placeCamera(camera, jet.position.z);
      },
    };
  };

/** The smoke a dry runway spun out of the wheels, a second later. */
export const landing: BuildScene = land(0, 1.2, (camera) => {
  camera.position.set(-9, 2.2, 9);
  camera.lookAt(0, 0.8, -8);
});

/** The sheets of water a wet runway throws, from behind the wing. */
export const wetLanding: BuildScene = land(3e-3, 1.1, (camera, jetMeters) => {
  camera.position.set(-9, 2.2, jetMeters + 14);
  camera.lookAt(0, 0.8, jetMeters + 3);
});
