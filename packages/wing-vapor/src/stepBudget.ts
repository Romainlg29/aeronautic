import { Matrix4, Vector4, type Camera } from "three";
import type { WingVapor } from "./WingVapor";

/** How much of the screen the box may cover before its steps coarsen */
const STEP_AREA = 0.15;

/** How coarse they may get */
const MAX_STEP_SCALE = 3;

/** Smaller than this share of the screen's height, its patches are dropped */
const DETAIL_HEIGHT = 0.06;

const scratchProject = new Matrix4();
const scratchView = new Matrix4();
const scratchCorner = new Vector4();

/** The rectangle round the box on screen, clip space */
const onScreen = { left: -1, right: 1, bottom: -1, top: 1 };

const coverScreen = () => {
  onScreen.left = -1;
  onScreen.right = 1;
  onScreen.bottom = -1;
  onScreen.top = 1;
};

/**
 * Find the rectangle round the box's eight corners: the whole screen when
 * one is behind the camera, which is then in or beside the box.
 * @param vapor Whose box it is
 * @hot
 */
const projectBox = ({ uniforms }: WingVapor) => {
  const min = uniforms.boxMin.value;
  const max = uniforms.boxMax.value;

  onScreen.left = Infinity;
  onScreen.right = -Infinity;
  onScreen.bottom = Infinity;
  onScreen.top = -Infinity;

  for (let corner = 0; corner < 8; corner++) {
    scratchCorner
      .set(
        corner % 2 === 0 ? min.x : max.x,
        corner % 4 < 2 ? min.y : max.y,
        corner < 4 ? min.z : max.z,
        1,
      )
      .applyMatrix4(scratchProject);

    if (scratchCorner.w <= 0) {
      coverScreen();

      return;
    }

    const x = scratchCorner.x / scratchCorner.w;
    const y = scratchCorner.y / scratchCorner.w;

    onScreen.left = Math.min(onScreen.left, x);
    onScreen.right = Math.max(onScreen.right, x);
    onScreen.bottom = Math.min(onScreen.bottom, y);
    onScreen.top = Math.max(onScreen.top, y);
  }
};

/** @hot */
const clippedLength = (from: number, to: number): number =>
  Math.max(Math.min(to, 1) - Math.max(from, -1), 0);

/**
 * Share the march out by how much of the screen the vapour covers.
 *
 * Past `STEP_AREA` the steps coarsen as the square root of the area, so a
 * frame costs about the same however close the camera comes. Smaller than
 * `DETAIL_HEIGHT`, the moisture's patches are finer than a pixel.
 * @param vapor Whose it is
 * @param camera The camera about to draw it
 * @hot
 * @internal
 */
export const budget = (vapor: WingVapor, camera: Camera) => {
  scratchProject.multiplyMatrices(
    camera.projectionMatrix,
    scratchView.multiplyMatrices(
      camera.matrixWorldInverse,
      vapor.mesh.matrixWorld,
    ),
  );
  projectBox(vapor);

  const width = clippedLength(onScreen.left, onScreen.right);
  const height = clippedLength(onScreen.bottom, onScreen.top);
  const covered = (width * height) / 4;

  vapor.uniforms.stepScale.value = Math.min(
    Math.max(Math.sqrt(covered / STEP_AREA), 1),
    MAX_STEP_SCALE,
  );
  vapor.uniforms.detail.value = height / 2 > DETAIL_HEIGHT ? 1 : 0;
};
