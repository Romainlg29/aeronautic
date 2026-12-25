import { SeenMiddle, sendQuads } from "@aeronautic/core";
import {
  Vector3,
  type Camera,
  type InstancedBufferGeometry,
  type InstancedBufferAttribute,
} from "three";
import { DUST_ATTRIBUTES } from "../drawing/dustMaterial";
import type { Rotor } from "../Rotor";
import { PUFF_SECONDS } from "./DustCloud";

/** How long a puff takes to come up, and the share of its life it goes in */
const APPEAR_SECONDS = 0.5;
const GO_SHARE = 0.4;

const middle = new SeenMiddle();
const point = new Vector3();

/**
 * How much of a puff is drawn, so none comes or goes at once.
 * @hot
 */
const shown = (ageSeconds: number): number => {
  const going = (PUFF_SECONDS - ageSeconds) / (GO_SHARE * PUFF_SECONDS);

  return (
    Math.min(ageSeconds / APPEAR_SECONDS, 1) * Math.min(Math.max(going, 0), 1)
  );
};

/**
 * Line the puffs up, the farthest first, and find where the cloud is seen.
 * @hot
 */
const sortPuffs = ({ _cloud: cloud, _order: order }: Rotor, camera: Camera) => {
  order.begin();
  middle.begin();

  for (let index = 0; index < cloud.count; index++) {
    point
      .fromArray(cloud.positions, index * 3)
      .add(cloud.origin)
      .applyMatrix4(camera.matrixWorldInverse);
    order.add(index, -point.z);
    middle.add(point.x, point.y, point.z, cloud.sigmaMeters[index]);
  }

  order.end();
};

/**
 * Write the puffs for this camera, the farthest first.
 * @param rotor Whose they are
 * @param camera The camera
 * @hot
 * @internal
 */
export const drawDust = (rotor: Rotor, camera: Camera) => {
  const { _cloud: cloud, _order: order, _shade: shade, cloud: mesh } = rotor;
  const geometry = mesh.geometry as InstancedBufferGeometry;
  const places = geometry.getAttribute("puffPlace") as InstancedBufferAttribute;
  const optics = geometry.getAttribute(
    "puffOptics",
  ) as InstancedBufferAttribute;
  const extinction = rotor._grainExtinction;
  const ground = rotor._ground.groundY - cloud.origin.y;

  mesh.matrixWorld.makeTranslation(cloud.origin);

  sortPuffs(rotor, camera);
  middle.sort(mesh, camera.matrixWorld);

  // One puff of nothing rather than none, so its pipeline is built early
  if (cloud.count === 0) optics.array[0] = 0;

  for (let place = 0; place < cloud.count; place++) {
    const index = order.at(place);
    const at = place * 4;

    places.array[at] = cloud.positions[index * 3];
    places.array[at + 1] = cloud.positions[index * 3 + 1];
    places.array[at + 2] = cloud.positions[index * 3 + 2];
    places.array[at + 3] = cloud.sigmaMeters[index];
    optics.array[at] =
      extinction * cloud.massKilograms[index] * shown(cloud.ageSeconds[index]);
    shade.look(cloud, index, rotor._sunHeight, ground);
    optics.array[at + 1] = shade.shade;
    optics.array[at + 3] = shade.through;
    optics.array[at + 2] = cloud.seeds[index];
  }

  sendQuads(geometry, DUST_ATTRIBUTES, cloud.count);
};
