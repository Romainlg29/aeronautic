import { Matrix4, Vector3, type Mesh } from "three";

// Where three sorts an effect from, among the others
// See docs/design/core.md, "Which effect is in front"

/**
 * The `renderOrder` of everything the effects blend over the scene: the same
 * for all, so that their depth decides. Glare is over it, on the eye.
 * @internal
 */
export const EFFECT_RENDER_ORDER = 1;

const toMesh = new Matrix4();
const seen = new Vector3();

/**
 * Sort a mesh by where what it draws is, not by its origin: three reads the
 * middle of its geometry's bounding sphere. It counts from the next frame.
 * @param mesh The mesh. Its geometry is its own
 * @param middle The middle of what it draws, in the world
 * @hot
 * @internal
 */
export const sortFrom = (mesh: Mesh, middle: Readonly<Vector3>) => {
  const { geometry, parent } = mesh;

  if (!geometry.boundingSphere) geometry.computeBoundingSphere();

  // As its matrix will be when three sorts: `onBeforeRender` may have put
  // another one there since, to draw it
  if (!mesh.matrixWorldAutoUpdate) toMesh.copy(mesh.matrixWorld);
  else if (parent) toMesh.multiplyMatrices(parent.matrixWorld, mesh.matrix);
  else toMesh.copy(mesh.matrix);

  geometry.boundingSphere!.center.copy(middle).applyMatrix4(toMesh.invert());
};

/**
 * The middle of what a camera sees of many puffs, each counted by how big it
 * looks: of a trail that runs to the horizon it is the near end that covers
 * what is behind it.
 * @example
 * ```tsx
 * import { SeenMiddle } from "@aeronautic/core";
 *
 * const middle = new SeenMiddle();
 *
 * middle.begin();
 * middle.add(0, 0, -10, 1);
 * middle.add(0, 0, -1000, 1);
 * console.log(middle.isKnown);
 * ```
 * @internal
 */
export class SeenMiddle {
  protected readonly _sum = new Vector3();
  protected _weight = 0;

  /** Whether any was added */
  get isKnown(): boolean {
    return this._weight > 0;
  }

  /** @hot */
  begin() {
    this._sum.set(0, 0, 0);
    this._weight = 0;
  }

  /**
   * Count one, where it is in the camera's view.
   * @param x To the right
   * @param y Up
   * @param z Towards the camera
   * @param radiusMeters How big it is
   * @hot
   */
  add(x: number, y: number, z: number, radiusMeters: number) {
    const area = radiusMeters * radiusMeters;
    const weight = area / (x * x + y * y + z * z + area + 1e-6);

    this._sum.x += x * weight;
    this._sum.y += y * weight;
    this._sum.z += z * weight;
    this._weight += weight;
  }

  /**
   * Sort a mesh from it, or several. With none added they are left as they were.
   * @param mesh The mesh
   * @param cameraWorld The camera's `matrixWorld`
   * @hot
   */
  sort(mesh: Mesh, cameraWorld: Matrix4) {
    if (!this.isKnown) return;

    sortFrom(
      mesh,
      seen
        .copy(this._sum)
        .multiplyScalar(1 / this._weight)
        .applyMatrix4(cameraWorld),
    );
  }
}
