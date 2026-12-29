import { Contrails, MissileSmoke } from "@aeronautic/contrails";
import { SeaSpray, WingVapor } from "@aeronautic/wing-vapor";
import {
  Color,
  Mesh,
  MeshStandardMaterial,
  Object3D,
  PlaneGeometry,
} from "three";
import { buildJet } from "./aircraft";
import type { BuildScene } from "./types";

const SKY = new Color(0x3f6fa8);

/** A hard pull in damp air: the sheet over the wing, and the tips' vortices. */
export const wingVapor: BuildScene = async ({ scene, camera }) => {
  const jet = buildJet();
  const vapor = new WingVapor({
    object: jet,
    airspeedMetersPerSecond: 190,
    angleOfAttackRadians: 0.32,
    altitudeMeters: 300,
    relativeHumidity: 0.92,
    sunDirection: [5, 10, 5],
  });

  await vapor.captureAsync(jet);
  scene.background = SKY;
  scene.add(jet, vapor.mesh);
  camera.position.set(-12, 9, 14);
  camera.lookAt(0, 0, 4);

  return { seconds: 0.5 };
};

/** Two engines' trails at the tropopause, laid along a turn. */
export const contrails: BuildScene = ({ scene, camera }) => {
  const jet = buildJet();
  const trails = new Contrails({
    object: jet,
    engines: [
      [-3, 0, 5],
      [3, 0, 5],
    ],
    airspeedMetersPerSecond: 250,
    altitudeMeters: 11_000,
    relativeHumidity: 0.66,
    sunDirection: [5, 10, 5],
  });
  let heading = 0;

  scene.background = SKY;
  scene.add(jet, trails.mesh);

  return {
    seconds: 6,
    update: (deltaSeconds) => {
      heading += 0.06 * deltaSeconds;
      jet.rotation.y = heading;
      jet.translateZ(-250 * deltaSeconds);
      camera.position.copy(jet.position);
      camera.position.x -= 40;
      camera.position.y += 25;
      camera.position.z -= 60;
      camera.lookAt(jet.position.x, jet.position.y, jet.position.z + 120);
    },
  };
};

/**
 * Two missiles crossing the view, climbing in a turn: one with aluminium in it,
 * and below it one with none, whose smoke is only a haze. Both have burnt out
 * by the picture, their trails still in the air.
 */
export const missileSmoke: BuildScene = ({ scene, camera }) => {
  const smoke = new MissileSmoke({
    altitudeMeters: 3_000,
    sunDirection: [5, 10, 5],
  });
  const missiles = [new Object3D(), new Object3D()];
  let seconds = 0;

  missiles.forEach((missile, index) => {
    missile.position.set(-60, index === 0 ? -20 : -34, -110);
    missile.rotation.y = -1;
    scene.add(missile);
    smoke.addMotor(missile, {
      propellant: index === 0 ? "aluminized" : "reducedSmoke",
      burnSeconds: 3,
    });
  });

  scene.background = SKY;
  scene.add(smoke.mesh);
  camera.lookAt(0, 0.02, -1);

  return {
    seconds: 4,
    update: (deltaSeconds) => {
      seconds += deltaSeconds;

      const speed = 250 + 200 * Math.min(seconds, 3);

      for (const missile of missiles) {
        missile.rotation.x += 0.06 * deltaSeconds;
        missile.rotation.y -= 0.05 * deltaSeconds;
        missile.translateZ(-speed * deltaSeconds);
      }
    },
  };
};

/**
 * A low pass in a turn: the low wingtip a few metres over the sea, and the
 * water its wake has torn off behind it.
 */
export const seaSpray: BuildScene = async ({ scene, camera }) => {
  const jet = buildJet();
  const vapor = new WingVapor({
    object: jet,
    airspeedMetersPerSecond: 210,
    angleOfAttackRadians: 0.11,
    altitudeMeters: 10,
    relativeHumidity: 0.6,
    sunDirection: [-6, 3, 4],
  });
  const spray = new SeaSpray({ vapor });
  const sea = new Mesh(
    new PlaneGeometry(20_000, 20_000),
    new MeshStandardMaterial({ color: 0x0c2a44, roughness: 0.6 }),
  );
  let heading = 0;

  await vapor.captureAsync(jet);
  sea.rotation.x = -Math.PI / 2;
  jet.rotation.order = "YXZ";
  jet.position.y = 7;
  scene.background = SKY;
  scene.add(sea, jet, vapor.mesh, spray.mesh);

  return {
    seconds: 4,
    update: (deltaSeconds) => {
      heading += 0.13 * deltaSeconds;
      jet.rotation.set(0, heading, 0.9);
      jet.position.x -= Math.sin(heading) * 210 * deltaSeconds;
      jet.position.z -= Math.cos(heading) * 210 * deltaSeconds;
      camera.position.set(
        jet.position.x - Math.sin(heading - 0.35) * 26,
        9,
        jet.position.z - Math.cos(heading - 0.35) * 26,
      );
      camera.lookAt(jet.position.x, 5, jet.position.z);
    },
  };
};
