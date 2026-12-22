import { Matrix4, Vector3, type Object3D } from "three";
import { fitHinge, insertPivot, vertices } from "../hinges";
import {
  FIXED_NAMES,
  NAMED_KINDS,
  NAMED_LIMITS,
  NAMED_POSITIVE,
  surfaceKind,
} from "../surfaceNames";
import type { ControlSurface, SurfaceKind } from "../surfaceTypes";
import { sideOf } from "./sideOf";

/**
 * Whether a node is under one already found, or is one.
 * @param node The node
 * @param taken The nodes found so far
 * @returns Whether it is
 */
const under = (node: Object3D, taken: Set<Object3D>): boolean => {
  for (let at: Object3D | null = node; at; at = at.parent) {
    if (taken.has(at)) return true;
  }

  return false;
};

/**
 * Whether a node holds one already found below it.
 * @param node The node
 * @param taken The nodes found so far
 * @returns Whether it does
 */
const holds = (node: Object3D, taken: Set<Object3D>): boolean => {
  let found = false;

  node.traverse((child) => {
    if (child !== node && taken.has(child)) found = true;
  });

  return found;
};

/**
 * The way a positive turn of a found-by-name part must move a point of it,
 * in the aircraft's frame.
 * @param kind What it is
 * @param name Its name, for a split surface's halves
 * @param vertical Whether its hinge stands up, as a rudder's
 * @returns The direction
 */
const positiveDirection = (
  kind: SurfaceKind,
  name: string,
  vertical: boolean,
): Vector3 => {
  if (kind === "rudder" || (vertical && kind !== "leadingEdgeFlap")) {
    // Trailing edge right; +z is left
    return new Vector3(0, 0, -1);
  }

  if (kind === "airbrake" || kind === "spoiler" || kind === "dragRudder") {
    return new Vector3(0, /lower|bottom|under/i.test(name) ? -1 : 1, 0);
  }

  // Trailing edge down, or for a leading-edge flap, its leading edge down
  return new Vector3(0, -1, 0);
};

/**
 * Whether a node's name says it is a moving part: the outermost node of a
 * name, none of a rig's own, and none inside or around a part already found.
 * @param node The node
 * @param taken The nodes found so far
 * @returns Whether it is one
 * @internal
 */
export const isNamedPart = (node: Object3D, taken: Set<Object3D>): boolean =>
  NAMED_KINDS.has(surfaceKind(node.name)) &&
  !/^(HINGE|CTRL)_/.test(node.name) &&
  !FIXED_NAMES.test(node.name) &&
  !under(node, taken) &&
  !holds(node, taken);

/**
 * Fit a hinge to a panel, turned so a positive turn moves its far edge the
 * way its kind says.
 */
const orientHinge = (
  points: readonly Vector3[],
  kind: SurfaceKind,
  name: string,
) => {
  const hinge = fitHinge(points, kind === "leadingEdgeFlap");
  const far = new Vector3();

  for (const point of points) far.add(point);

  far.divideScalar(points.length).sub(hinge.point);
  far.addScaledVector(hinge.axis, -far.dot(hinge.axis));

  const isVertical = Math.abs(hinge.axis.y) > 0.7;
  const moves = new Vector3().crossVectors(hinge.axis, far);

  if (moves.dot(positiveDirection(kind, name, isVertical)) < 0) {
    hinge.axis.negate();
  }

  return hinge;
};

/**
 * Give a panel found by its name a pivot, at a hinge fitted to it.
 * @param node The panel
 * @param into World to the aircraft's frame
 * @returns The part, or null for a node with no panel in it
 * @internal
 */
export const pivotNamed = (
  node: Object3D,
  into: Matrix4,
): ControlSurface | null => {
  const kind = surfaceKind(node.name);
  const points = vertices(node, into);

  if (points.length < 3) return null;

  const hinge = orientHinge(points, kind, node.name);
  const world = new Matrix4().copy(into).invert();
  const pivot = insertPivot(
    node,
    hinge.point.clone().applyMatrix4(world),
    hinge.axis.clone().transformDirection(world),
  );
  const [min, max] = NAMED_LIMITS[kind] ?? [-30, 30];

  return {
    name: node.name,
    kind,
    node: pivot,
    motion: "rotation",
    unit: "deg",
    scale: Math.PI / 180,
    min,
    max,
    rest: 0,
    side: sideOf(node.name, pivot, into),
    group: kind,
    positive: NAMED_POSITIVE[kind] ?? "trailing_edge_down",
    foundBy: "name",
    extras: {},
    basePosition: pivot.position.clone(),
    baseQuaternion: pivot.quaternion.clone(),
  };
};
