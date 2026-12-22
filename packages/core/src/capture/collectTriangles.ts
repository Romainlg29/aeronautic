import { Matrix4, Vector3, type Mesh, type Object3D } from "three";
import { canonicalFrame } from "./canonicalFrame";
import type { CaptureOptions } from "./captureTypes";
import { SLICE_TRIANGLES, run } from "./steps";

/** A mesh, and where it was when the capture began */
type PlacedMesh = { mesh: Mesh; matrix: Matrix4 };

const scratchPoint = new Vector3();

/**
 * Whether a mesh is drawn: it and every parent up to the root visible.
 * @param mesh The mesh
 * @param root Where to stop looking
 * @returns Whether it shows
 */
const isShown = (mesh: Object3D, root: Object3D): boolean => {
  for (let node: Object3D | null = mesh; node; node = node.parent) {
    if (!node.visible) {
      return false;
    }

    if (node === root) {
      break;
    }
  }

  return true;
};

/**
 * Gather the meshes with where each one is: the model may move or animate
 * between the slices, and all must be measured in the one pose.
 */
const placeMeshes = (
  object: Object3D,
  options: CaptureOptions,
): PlacedMesh[] => {
  const keep = options.filter ?? ((mesh: Mesh) => isShown(mesh, object));
  const placed: PlacedMesh[] = [];

  object.updateWorldMatrix(true, true);

  // The object's world, then the frame on it, inverted: world to canonical
  const into = new Matrix4()
    .multiplyMatrices(object.matrixWorld, canonicalFrame(options))
    .invert();

  object.traverse((node) => {
    const mesh = node as Mesh;

    if (!mesh.isMesh || !keep(mesh)) return;

    placed.push({
      mesh,
      matrix: new Matrix4().multiplyMatrices(into, mesh.matrixWorld),
    });
  });

  return placed;
};

/** One mesh's triangles, a slice at a time */
const meshTriangleSteps = function* meshTriangleSteps({
  mesh,
  matrix,
}: PlacedMesh): Generator<void, Float32Array> {
  const { geometry } = mesh;

  if (!geometry.hasAttribute("position")) return new Float32Array(0);

  const position = geometry.getAttribute("position");
  const index = geometry.getIndex();
  const count = index ? index.count : position.count;
  const triangles = new Float32Array(Math.floor(count / 3) * 9);
  const sliceCorners = SLICE_TRIANGLES * 3;

  for (let corner = 0; corner < triangles.length / 3; corner++) {
    scratchPoint
      .fromBufferAttribute(position, index ? index.getX(corner) : corner)
      .applyMatrix4(matrix)
      .toArray(triangles, corner * 3);

    if (corner % sliceCorners === sliceCorners - 1) yield;
  }

  return triangles;
};

/**
 * `collectTriangles`, as steps, a mesh or a slice of one at a time.
 * @param object The model
 * @param options The frame, and which meshes to keep
 * @yields {void} Between slices of the work
 * @returns Nine floats a triangle
 * @example
 * ```tsx
 * import { runAsync, collectTriangleSteps } from "@aeronautic/core";
 * import type { Object3D } from "three";
 *
 * declare const model: Object3D;
 *
 * const triangles = await runAsync(collectTriangleSteps(model));
 *
 * console.log(triangles.length / 9, "triangles");
 * ```
 */
export const collectTriangleSteps = function* collectTriangleSteps(
  object: Object3D,
  options: CaptureOptions = {},
): Generator<void, Float32Array> {
  const chunks: Float32Array[] = [];

  for (const placed of placeMeshes(object, options)) {
    chunks.push(yield* meshTriangleSteps(placed));

    yield;
  }

  const triangles = new Float32Array(
    chunks.reduce((total, chunk) => total + chunk.length, 0),
  );
  let offset = 0;

  for (const chunk of chunks) {
    triangles.set(chunk, offset);
    offset += chunk.length;
  }

  return triangles;
};

/**
 * Every triangle of an object's meshes, in the canonical frame, flat.
 * @param object The model
 * @param options The frame, and which meshes to keep
 * @returns Nine floats a triangle
 * @example
 * ```tsx
 * import { collectTriangles } from "@aeronautic/core";
 * import { Mesh, BoxGeometry } from "three";
 *
 * const model = new Mesh(new BoxGeometry(12, 1, 18));
 * const triangles = collectTriangles(model);
 *
 * console.log(triangles.length / 9, "triangles");
 * ```
 */
export const collectTriangles = (
  object: Object3D,
  options: CaptureOptions = {},
): Float32Array => run(collectTriangleSteps(object, options));
