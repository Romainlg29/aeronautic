import { Rotor, type RotorSettings } from "@aeronautic/rotor";
import {
  Color,
  CylinderGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
  PlaneGeometry,
  SphereGeometry,
  Vector3,
} from "three";
import type { BuildScene, SceneContext } from "./types";

const HAZE = new Color(0x8fb0d0);
const DUST = new Color(0x9b8460);
const SEA = new Color(0x12303c);
const HUB_METERS = 3.8;

/** A cabin and a boom, about a utility helicopter's size, nose along -Z. */
const buildHelicopter = () => {
  const helicopter = new Group();
  const paint = new MeshStandardMaterial({ color: 0x39453a, roughness: 0.7 });
  const cabin = new Mesh(new SphereGeometry(1.4, 24, 16), paint);
  const boom = new Mesh(new CylinderGeometry(0.5, 0.25, 7.5, 16), paint);
  const mast = new Mesh(new CylinderGeometry(0.2, 0.3, 1.2, 12), paint);

  cabin.scale.set(1, 1, 2.6);
  cabin.position.set(0, 1.7, 0);
  boom.rotation.x = Math.PI / 2;
  boom.position.set(0, 2.1, 6.5);
  mast.position.set(0, HUB_METERS - 0.6, 0);
  helicopter.add(cabin, boom, mast);

  return helicopter;
};

const hoverOver = (
  { scene }: SceneContext,
  heightMeters: number,
  ground: Color,
  settings: RotorSettings,
) => {
  const helicopter = buildHelicopter();
  const rotor = new Rotor({ sunDirection: [5, 10, 5], ...settings });
  const floor = new Mesh(
    new PlaneGeometry(2000, 2000),
    new MeshStandardMaterial({ color: ground, roughness: 0.95 }),
  );

  floor.rotation.x = -Math.PI / 2;
  helicopter.position.y = heightMeters;
  rotor.group.position.y = HUB_METERS;
  helicopter.add(rotor.group);
  scene.background = HAZE;
  scene.add(floor, helicopter);

  return new Vector3(0, heightMeters + 1, 0);
};

/** Dust, coming up round a helicopter about to land on dry ground. */
export const rotorDust: BuildScene = (context) => {
  const target = hoverOver(context, 6, DUST, { surface: "dust" });

  context.camera.position.set(-52, 3, -30);
  context.camera.lookAt(target);

  return { seconds: 5 };
};

/** Spray off the sea, and the tips' vortices in the wet air over it. */
export const rotorSpray: BuildScene = (context) => {
  const target = hoverOver(context, 12, SEA, {
    surface: "water",
    relativeHumidity: 0.98,
  });

  context.camera.position.set(-40, 24, -30);
  context.camera.lookAt(target);

  return { seconds: 6 };
};
