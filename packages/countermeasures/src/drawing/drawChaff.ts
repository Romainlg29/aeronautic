import type { BufferGeometry, Object3D, PerspectiveCamera } from "three";
import type { Countermeasures } from "../Countermeasures";
import { chaffMiddle, chaffSigmas } from "../airborne";
import { CHAFF_SIGMAS, CHAFF_VERTICES } from "../chaff";
import type { Cloud, Renderer } from "../countermeasuresState";
import { tick } from "../flightStep";
import { attributeArray, drawLaid, drawNothing } from "../laidGeometry";
import {
  glintRgb,
  scratchAcross,
  scratchAlong,
  scratchCamera,
  scratchLeft,
  scratchMatrix,
  scratchNext,
  scratchOrigin,
  scratchPoint,
  scratchSun,
  scratchToward,
  scratchWorld,
  sectionRgb,
  sight,
} from "../scratch";
import {
  colorCloud,
  measureFibres,
  measureSweep,
  seenCloud,
} from "./chaffGlints";

/** Two triangles: (-,-) (+,-) (+,+), (-,-) (+,+) (-,+) */
const CORNER_X = [-1, 1, 1, -1, 1, -1] as const;
const CORNER_Y = [-1, -1, 1, -1, 1, 1] as const;

/**
 * Where a cloud is from here and how long it looks. A Gaussian seen along
 * the view is one across it, its long σ shortened as its path turns away.
 * @param countermeasures Whose it is
 * @param camera The camera
 * @param cloud The cloud
 * @hot
 */
const placeCloud = (
  countermeasures: Countermeasures,
  camera: PerspectiveCamera,
  cloud: Cloud,
) => {
  const age = countermeasures._timer.timeSeconds - cloud.bornSeconds;
  const at = chaffMiddle(countermeasures, cloud, age, scratchPoint);
  const sigmas = chaffSigmas(countermeasures, cloud, age, scratchNext);

  sight.to(
    scratchWorld.copy(at).add(scratchOrigin),
    countermeasures._extinction,
  );
  scratchToward
    .subVectors(scratchCamera, at)
    .multiplyScalar(1 / sight.distanceMeters);

  const cosine = cloud.direction.dot(scratchToward);
  const cosine2 = cosine * cosine;

  scratchAlong.copy(cloud.direction).addScaledVector(scratchToward, -cosine);

  if (scratchAlong.lengthSq() < 1e-12) {
    scratchAlong.set(1, 0, 0).applyQuaternion(camera.quaternion);
  }

  scratchAlong.normalize();
  scratchAcross.crossVectors(scratchToward, scratchAlong);

  // Two pixels wide at least, its chaff spread over that
  const smallest = sight.pixelRadians * sight.distanceMeters;

  seenCloud.acrossMeters = Math.max(sigmas.x, smallest);
  seenCloud.alongMeters = Math.max(
    Math.sqrt(
      sigmas.y * sigmas.y * (1 - cosine2) + sigmas.x * sigmas.x * cosine2,
    ),
    smallest,
  );
};

/**
 * Write a cloud's quad, facing the camera.
 * @param geometry The clouds'
 * @param first Its first vertex
 * @param seed What its glints are drawn from this frame
 * @hot
 */
const layCloud = (geometry: BufferGeometry, first: number, seed: number) => {
  const positions = attributeArray(geometry, "position");
  const colors = attributeArray(geometry, "color");
  const sparks = attributeArray(geometry, "glint");
  const depths = attributeArray(geometry, "chaff");

  scratchAlong.multiplyScalar(CHAFF_SIGMAS * seenCloud.alongMeters);
  scratchAcross.multiplyScalar(CHAFF_SIGMAS * seenCloud.acrossMeters);

  for (let corner = 0; corner < CHAFF_VERTICES; corner++) {
    const cornerX = CORNER_X[corner];
    const cornerY = CORNER_Y[corner];
    const vertex = first + corner;

    scratchLeft
      .copy(scratchWorld)
      .addScaledVector(scratchAlong, cornerX)
      .addScaledVector(scratchAcross, cornerY)
      .applyMatrix4(scratchMatrix)
      .toArray(positions, vertex * 3);
    colors.set(sectionRgb, vertex * 3);
    sparks.set(glintRgb, vertex * 4);
    sparks[vertex * 4 + 3] = seed;
    depths[vertex * 4] = cornerX;
    depths[vertex * 4 + 1] = cornerY;
    depths[vertex * 4 + 2] = seenCloud.tau;
    depths[vertex * 4 + 3] = seenCloud.glints;
  }
};

/**
 * Lay the chaff for this camera, just before it is drawn: a quad facing it
 * on each cloud, as long as the cloud looks along its path, with the
 * light it scatters and its depth through its middle.
 * @param countermeasures Whose it is
 * @param renderer The renderer
 * @param scene The scene, for its fog
 * @param camera The camera
 * @hot
 * @internal
 */
export const drawChaff = (
  countermeasures: Countermeasures,
  renderer: Renderer,
  scene: Object3D,
  camera: PerspectiveCamera,
) => {
  tick(countermeasures, renderer);

  const geometry = countermeasures.clouds.geometry;
  const clouds = countermeasures._clouds;

  if (!camera.isPerspectiveCamera || clouds.length === 0) {
    drawNothing(geometry);

    return;
  }

  sight.from(renderer, scene, camera);
  scratchSun.fromArray(countermeasures._look.sunDirection).normalize();
  scratchOrigin.setFromMatrixPosition(countermeasures.group.matrixWorld);
  scratchMatrix.copy(countermeasures.group.matrixWorld).invert();
  scratchCamera.copy(sight.camera).sub(scratchOrigin);

  for (let index = 0; index < clouds.length; index++) {
    const cloud = clouds[index];

    placeCloud(countermeasures, camera, cloud);
    measureFibres(
      countermeasures,
      countermeasures._timer.timeSeconds - cloud.bornSeconds,
    );
    measureSweep(countermeasures, cloud);
    colorCloud(countermeasures);
    layCloud(
      geometry,
      index * CHAFF_VERTICES,
      (cloud.seed + countermeasures._glintStep * 1_000_003) % 16_777_216,
    );
  }

  drawLaid(geometry, clouds.length * CHAFF_VERTICES);
};
