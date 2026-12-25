import {
  Vector3,
  type Camera,
  type InstancedBufferGeometry,
  type InstancedBufferAttribute,
} from "three";
import type { Rotor } from "../Rotor";
import { PUFF_SECONDS, type DustCloud } from "./DustCloud";

const BUCKETS = 512;

/** How long a puff takes to come up, and the share of its life it goes in */
const APPEAR_SECONDS = 0.5;
const GO_SHARE = 0.4;

const starts = new Uint32Array(BUCKETS + 1);
const buckets = new Uint16Array(4096);
const eye = new Vector3();
const ahead = new Vector3();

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

/** How far in front of the camera a puff is. @hot */
const depthOf = (positions: Float32Array, index: number): number =>
  (positions[index * 3] - eye.x) * ahead.x +
  (positions[index * 3 + 1] - eye.y) * ahead.y +
  (positions[index * 3 + 2] - eye.z) * ahead.z;

/**
 * Put each puff in a bucket by its depth, the farthest first, and count where
 * each bucket starts: a sort in two passes, with nothing allocated.
 * @hot
 */
const sortPuffs = (cloud: DustCloud) => {
  const { count, positions } = cloud;
  let near = Infinity;
  let far = -Infinity;

  for (let index = 0; index < count; index++) {
    const depth = depthOf(positions, index);

    near = Math.min(near, depth);
    far = Math.max(far, depth);
  }

  const scale = (BUCKETS - 1) / Math.max(far - near, 1e-3);

  starts.fill(0);

  for (let index = 0; index < count; index++) {
    const bucket = Math.floor((far - depthOf(positions, index)) * scale);

    buckets[index] = bucket;
    starts[bucket + 1]++;
  }

  for (let bucket = 0; bucket < BUCKETS; bucket++) {
    starts[bucket + 1] += starts[bucket];
  }
};

/** Send only what was written. @hot */
const upload = (attribute: InstancedBufferAttribute, count: number) => {
  attribute.clearUpdateRanges();
  attribute.addUpdateRange(0, count * attribute.itemSize);
  attribute.needsUpdate = true;
};

/**
 * Write the puffs for this camera, the farthest first.
 * @param rotor Whose they are
 * @param camera The camera
 * @hot
 * @internal
 */
export const drawDust = (rotor: Rotor, camera: Camera) => {
  const { _cloud: cloud, _shade: shade, cloud: mesh } = rotor;
  const geometry = mesh.geometry as InstancedBufferGeometry;
  const places = geometry.getAttribute("puffPlace") as InstancedBufferAttribute;
  const optics = geometry.getAttribute(
    "puffOptics",
  ) as InstancedBufferAttribute;
  const extinction = rotor._grainExtinction;
  const ground = rotor._ground.groundY - cloud.origin.y;

  mesh.matrixWorld.makeTranslation(cloud.origin);

  // One puff of nothing rather than none, so its pipeline is built early
  geometry.instanceCount = Math.max(cloud.count, 1);

  if (cloud.count === 0) {
    optics.array[0] = 0;
    upload(optics, 1);

    return;
  }

  eye.setFromMatrixPosition(camera.matrixWorld).sub(cloud.origin);
  camera.getWorldDirection(ahead);
  sortPuffs(cloud);

  for (let index = 0; index < cloud.count; index++) {
    const at = starts[buckets[index]]++ * 4;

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

  upload(places, cloud.count);
  upload(optics, cloud.count);
};
