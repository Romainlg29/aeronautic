import { canonicalFrame, type CaptureFrame } from "@aeronautic/core";
import { Matrix4, Vector3, type Mesh, type Object3D } from "three";
import type { ControlPanel, MovingSurface } from "./shapes";

/** The parts that turn an aircraft, and the flaps */
const TURNING = new Set([
  "elevon",
  "aileron",
  "elevator",
  "stabilator",
  "canard",
  "rudder",
  "flap",
]);

/** How far a panel reaches, and its area, as its triangles are gone through */
type Reach = { low: number; high: number; area: number };

const scratchMatrix = new Matrix4();
const scratchFirst = new Vector3();
const scratchSecond = new Vector3();
const scratchThird = new Vector3();
const corners = [scratchFirst, scratchSecond, scratchThird];

/** Add one triangle, seen from above or, upright, from the side */
const addTriangle = (reach: Reach, isUpright: boolean) => {
  for (const { y, z } of corners) {
    const out = isUpright ? y : Math.abs(z);

    reach.low = Math.min(reach.low, out);
    reach.high = Math.max(reach.high, out);
  }

  const across = scratchSecond
    .sub(scratchFirst)
    .cross(scratchThird.sub(scratchFirst));

  // Both skins of a closed panel face the view, so half of each half
  reach.area += Math.abs(isUpright ? across.z : across.y) / 4;
};

const addMesh = (
  reach: Reach,
  mesh: Mesh,
  into: Matrix4,
  isUpright: boolean,
) => {
  const position = mesh.geometry.getAttribute("position");
  const index = mesh.geometry.getIndex();
  const count = index ? index.count : position.count;

  scratchMatrix.multiplyMatrices(into, mesh.matrixWorld);

  for (let first = 0; first + 2 < count; first += 3) {
    for (const [corner, target] of corners.entries()) {
      const vertex = first + corner;

      target
        .fromBufferAttribute(position, index ? index.getX(vertex) : vertex)
        .applyMatrix4(scratchMatrix);
    }

    addTriangle(reach, isUpright);
  }
};

/** One moving part, or none if it has no size to speak of */
const measurePanel = (
  surface: MovingSurface,
  into: Matrix4,
): ControlPanel[] => {
  const reach: Reach = { low: Infinity, high: -Infinity, area: 0 };

  surface.node.traverse((node) => {
    const mesh = node as Mesh;

    if (mesh.isMesh && mesh.geometry.hasAttribute("position")) {
      addMesh(reach, mesh, into, surface.kind === "rudder");
    }
  });

  const length = reach.high - reach.low;

  if (!(length > 1e-2) || reach.area <= 0) return [];

  return [
    {
      kind: surface.kind,
      side: surface.side,
      from: reach.low,
      to: reach.high,
      chordMeters: reach.area / length,
      throwRadians:
        Math.max(Math.abs(surface.min), Math.abs(surface.max)) *
        Math.abs(surface.scale),
    },
  ];
};

/**
 * Measure the moving parts, where they are now: pose them at rest first. Each
 * one's chord is its area over how far it reaches, whatever the hinge's sweep.
 * @param object The model
 * @param surfaces Its moving parts
 * @param frame Which way it faces
 * @returns Those that turn the aircraft
 * @internal
 */
export const measureControls = (
  object: Object3D,
  surfaces: readonly MovingSurface[],
  frame: CaptureFrame = {},
): ControlPanel[] => {
  object.updateWorldMatrix(true, true);

  const into = object.matrixWorld
    .clone()
    .multiply(canonicalFrame(frame))
    .invert();

  return surfaces
    .filter(({ kind }) => TURNING.has(kind))
    .flatMap((surface) => measurePanel(surface, into));
};
