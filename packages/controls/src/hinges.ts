import { type CaptureFrame, canonicalFrame } from "@aeronautic/core";
import {
  type Object3D,
  Matrix4,
  Vector3,
  type Mesh,
  Group,
  Quaternion,
} from "three";

/**
 * The aircraft's frame, as a matrix from world space into it.
 * @param root The model
 * @param frame Which way it faces
 * @returns World to the canonical frame: x aft, y up, z left
 * @internal
 */
export const intoFrame = (root: Object3D, frame: CaptureFrame): Matrix4 =>
  new Matrix4()
    .multiplyMatrices(root.matrixWorld, canonicalFrame(frame))
    .invert();

/**
 * Every vertex under a node, in the aircraft's frame.
 * @param node The node
 * @param into World to the aircraft's frame
 * @returns The points
 * @internal
 */
export const vertices = (node: Object3D, into: Matrix4): Vector3[] => {
  const points: Vector3[] = [];
  const to = new Matrix4();

  node.traverse((child) => {
    const mesh = child as Mesh;
    const position = mesh.isMesh
      ? mesh.geometry?.getAttribute("position")
      : undefined;

    if (!position) return;

    to.multiplyMatrices(into, mesh.matrixWorld);

    // Enough to fit a hinge to, however dense the mesh
    const step = Math.max(1, Math.floor(position.count / 4000));

    for (let index = 0; index < position.count; index += step) {
      points.push(
        new Vector3().fromBufferAttribute(position, index).applyMatrix4(to),
      );
    }
  });

  return points;
};

/**
 * The principal axis of a cloud of points.
 * @param points The points
 * @param centre Their centroid
 * @returns The unit direction they spread along the most
 */
const principalAxis = (
  points: readonly Vector3[],
  centre: Vector3,
): Vector3 => {
  let xx = 0;
  let xy = 0;
  let xz = 0;
  let yy = 0;
  let yz = 0;
  let zz = 0;

  for (const point of points) {
    const x = point.x - centre.x;
    const y = point.y - centre.y;
    const z = point.z - centre.z;

    xx += x * x;
    xy += x * y;
    xz += x * z;
    yy += y * y;
    yz += y * z;
    zz += z * z;
  }

  // Power iteration: the covariance's largest eigenvector
  const axis = new Vector3(1, 1, 1).normalize();
  const next = new Vector3();

  for (let step = 0; step < 64; step++) {
    next.set(
      xx * axis.x + xy * axis.y + xz * axis.z,
      xy * axis.x + yy * axis.y + yz * axis.z,
      xz * axis.x + yz * axis.y + zz * axis.z,
    );

    if (next.lengthSq() === 0) break;

    axis.copy(next.normalize());
  }

  return axis;
};

/**
 * A hinge line fitted to a flat panel: along its span, through its forward
 * edge for a trailing-edge surface, its aft edge for a leading-edge one.
 * @param points The panel's vertices, in the aircraft's frame
 * @param leading Whether it hangs off a leading edge
 * @returns A point on the hinge and its direction, in the aircraft's frame
 * @example
 * ```tsx
 * import { fitHinge } from "@aeronautic/controls";
 * import { Vector3 } from "three";
 *
 * const corners = [
 *   new Vector3(0, 0, 0),
 *   new Vector3(3, 0, 0),
 *   new Vector3(3, 0, 1),
 *   new Vector3(0, 0, 1),
 * ];
 * const { point, axis } = fitHinge(corners);
 *
 * console.log(point, axis);
 * ```
 */
export const fitHinge = (
  points: readonly Vector3[],
  leading = false,
): { point: Vector3; axis: Vector3 } => {
  const centre = new Vector3();

  for (const point of points) centre.add(point);

  centre.divideScalar(Math.max(points.length, 1));

  const span = principalAxis(points, centre);

  // The chord: aft, square to the span
  const chord = new Vector3(1, 0, 0).addScaledVector(span, -span.x);

  if (chord.lengthSq() < 1e-6) {
    chord.set(0, 1, 0).addScaledVector(span, -span.y);
  }

  chord.normalize();

  // Along the span in bins, the edge point of each: its most forward, or its
  // most aft
  const BINS = 12;

  let low = Infinity;
  let high = -Infinity;

  for (const point of points) {
    const along = point.dot(span);

    low = Math.min(low, along);
    high = Math.max(high, along);
  }

  const width = (high - low) / BINS || 1;
  const edge: (Vector3 | undefined)[] = new Array<Vector3 | undefined>(BINS);

  for (const point of points) {
    const bin = Math.min(BINS - 1, Math.floor((point.dot(span) - low) / width));
    const held = edge[bin];
    const at = point.dot(chord);

    if (!held || (leading ? at > held.dot(chord) : at < held.dot(chord))) {
      edge[bin] = point;
    }
  }

  const line = edge.filter((point): point is Vector3 => point !== undefined);

  if (line.length < 2) {
    return { point: centre, axis: span };
  }

  const middle = new Vector3();

  for (const point of line) middle.add(point);

  middle.divideScalar(line.length);

  // The edge's own direction, kept to the span's sense
  const axis = principalAxis(line, middle);

  if (axis.dot(span) < 0) axis.negate();

  return { point: middle, axis };
};

/**
 * Put a pivot in above a node, at a hinge, so it turns about it.
 * @param node The node
 * @param point The hinge, in world space
 * @param axis Its direction, in world space
 * @returns The pivot, its local X along the hinge
 * @internal
 */
export const insertPivot = (
  node: Object3D,
  point: Vector3,
  axis: Vector3,
): Group => {
  const parent = node.parent!;
  const pivot = new Group();

  pivot.name = `HINGE_auto_${node.name}`;

  parent.updateWorldMatrix(true, false);

  const parentRotation = new Quaternion();

  parent.matrixWorld.decompose(new Vector3(), parentRotation, new Vector3());

  pivot.position.copy(parent.worldToLocal(point.clone()));
  pivot.quaternion.setFromUnitVectors(
    new Vector3(1, 0, 0),
    axis.clone().applyQuaternion(parentRotation.invert()).normalize(),
  );

  parent.add(pivot);
  pivot.updateMatrixWorld(true);
  pivot.attach(node);

  return pivot;
};
