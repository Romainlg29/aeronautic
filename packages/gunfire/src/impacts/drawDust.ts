import { SeenMiddle, SightLine } from "@aeronautic/core";
import { Vector3, type Object3D, type PerspectiveCamera } from "three";
import { layEnd, layLight, layTear, linesLaid } from "../lines";
import type { Renderer } from "../step";
import type { BulletImpacts } from "./BulletImpacts";
import { fleckPath, fleckWidth, type Fleck } from "./flecks";
import { stepImpacts } from "./stepImpacts";

/**
 * How much of the sun's light a cloud too thick to see through sends to the
 * eye: a matt surface's 1/π, less what of it is turned from the sun
 */
const SUN_SHARE = 0.75 / Math.PI;

/** How much more of it shows with the sun behind the eye, and less facing it */
const SUN_TURN = 0.4;

/** The share of the sky a cloud near the ground sees */
const SKY_SHARE = 0.5;

/** The share of the most jets that fade, so none vanishes to make room */
const FADING_SHARE = 0.4;

/** The puff of a hit on metal: a pale grey */
const SMOKE_COLOR = [0.5, 0.5, 0.5] as const;

const sight = new SightLine();
const middle = new SeenMiddle();
const point = new Vector3();
const sun = new Vector3();
const color: [number, number, number] = [0, 0, 0];

/**
 * Lay one end of a jet, no lower than its own width over the surface: a cloud
 * lies on the ground, and is not cut in half by it.
 * @hot
 */
const layJetEnd = (
  impacts: BulletImpacts,
  line: number,
  fleck: Fleck,
  velocity: Vector3,
) => {
  const age = impacts._timer.timeSeconds - fleck.bornSeconds;
  const { turbulenceSquareMetersPerCubicSecond } = impacts._values;
  const sigma = fleckWidth(fleck, age, turbulenceSquareMetersPerCubicSecond);

  fleckPath(fleck, velocity, age, point);

  if (fleck.kind === "soil") {
    const height =
      point.dot(fleck.normal) - fleck.from.dot(fleck.normal) - sigma;

    if (height < 0) point.addScaledVector(fleck.normal, -height);
  }

  sight.to(point.add(impacts._origin), impacts._extinction);

  const { view } = sight;
  const seen = Math.max(sigma, sight.pixelRadians * sight.distanceMeters);

  layEnd(impacts.dust.geometry, line, view, seen);
  middle.add(view.x, view.y, view.z, seen);
};

/** @hot */
const colorOf = (impacts: BulletImpacts, { kind }: Fleck) => {
  if (kind === "soil") return impacts._values.dustColor;

  return kind === "water" ? impacts._values.splashColor : SMOKE_COLOR;
};

/**
 * How much of a jet is shown: once there is room for no more, the oldest thin
 * out before new ones take their places.
 * @hot
 */
const shownOf = (impacts: BulletImpacts, index: number) => {
  const { jets: most } = impacts._quality;
  const newer = most - impacts._jets.count + index;

  return Math.min((newer + 1) / (FADING_SHARE * most), 1);
};

/** @hot */
const layJet = (impacts: BulletImpacts, index: number, fleck: Fleck) => {
  const values = impacts._values;
  const { geometry } = impacts.dust;
  const age = impacts._timer.timeSeconds - fleck.bornSeconds;
  const left = 1 - age / fleck.lifeSeconds;
  const albedo = colorOf(impacts, fleck);

  layJetEnd(impacts, index * 2, fleck, fleck.tailVelocity);
  layJetEnd(impacts, index * 2 + 1, fleck, fleck.velocity);

  // Its lit side is seen with the sun behind the eye
  const facing =
    point.subVectors(sight.camera, point).dot(sun) / sight.distanceMeters;
  const sunlight = values.sunIntensity * SUN_SHARE * (1 + SUN_TURN * facing);

  for (let channel = 0; channel < 3; channel++) {
    color[channel] =
      albedo[channel] *
      sight.transmission[channel] *
      sight.kept *
      (values.sunColor[channel] * sunlight +
        values.skyColor[channel] * values.skyIntensity * SKY_SHARE);
  }

  layLight(
    geometry,
    index,
    color,
    fleck.amount * left * shownOf(impacts, index) * sight.meanTransmission,
  );
  layTear(geometry, index, fleck.seed);
};

/**
 * Lay the dust, the water and the smoke for this camera, just before they are
 * drawn.
 * @param impacts Whose they are
 * @param renderer The renderer
 * @param scene The scene, for its fog
 * @param camera The camera
 * @hot
 * @internal
 */
export const drawDust = (
  impacts: BulletImpacts,
  renderer: Renderer,
  scene: Object3D,
  camera: PerspectiveCamera,
) => {
  stepImpacts(impacts, renderer);

  const { _jets: jets } = impacts;
  const count = camera.isPerspectiveCamera ? jets.count : 0;

  if (count > 0) {
    sight.from(renderer, scene, camera);
    sun.fromArray(impacts._values.sunDirection).normalize();
  }

  middle.begin();

  for (let index = 0; index < count; index++) {
    layJet(impacts, index, jets.items[index]);
  }

  middle.sort(impacts.dust, camera.matrixWorld);
  linesLaid(impacts.dust.geometry, count);
};
