import type { Matrix4, Object3D } from "three";
import { surfaceKind } from "../surfaceNames";
import type { ControlSurface } from "../surfaceTypes";
import { sideOf } from "./sideOf";

const DEGREE = Math.PI / 180;

/** What a rig's node says that a part has a field for */
const READ = new Set([
  "name",
  "ctrl_type",
  "axis",
  "unit",
  "min",
  "max",
  "rest",
  "group",
  "positive",
]);

/**
 * Read a rig's number, or a default.
 * @param value What the extras hold
 * @param fallback What to use if it is not a number
 * @returns The number
 */
const numberOr = (value: unknown, fallback: number): number =>
  typeof value === "number" && Number.isFinite(value) ? value : fallback;

const textOr = (value: unknown, fallback: string): string =>
  typeof value === "string" ? value : fallback;

/** Radians, or metres for a part that slides, per unit of its value */
const unitScale = (
  motion: ControlSurface["motion"],
  unit: string,
  degreesPerUnit: unknown,
): number => {
  if (motion === "translation" || unit === "rad") return 1;

  return unit === "normalized" ? numberOr(degreesPerUnit, 1) * DEGREE : DEGREE;
};

/**
 * Read a rig's own moving part off its node: a `ctrl_type` extra of
 * `rotation` or `translation`.
 * @param node The node
 * @param into World to the aircraft's frame
 * @returns The part, or null for a node that is not one
 * @internal
 */
export const readRigged = (
  node: Object3D,
  into: Matrix4,
): ControlSurface | null => {
  const extras = node.userData as Record<string, unknown>;
  const motion = extras.ctrl_type;

  if (motion !== "rotation" && motion !== "translation") return null;

  const unit = textOr(extras.unit, "deg");
  const group = textOr(extras.group, "");

  return {
    name: node.name,
    kind: surfaceKind(`${node.name} ${group}`),
    node,
    motion,
    unit,
    scale: unitScale(motion, unit, extras.deg_per_unit),
    min: numberOr(extras.min, -Infinity),
    max: numberOr(extras.max, Infinity),
    rest: numberOr(extras.rest, 0),
    side: sideOf(node.name, node, into),
    group,
    positive: textOr(extras.positive, ""),
    foundBy: "rig",
    extras: Object.fromEntries(
      Object.entries(extras).filter(([key]) => !READ.has(key)),
    ),
    basePosition: node.position.clone(),
    baseQuaternion: node.quaternion.clone(),
  };
};
