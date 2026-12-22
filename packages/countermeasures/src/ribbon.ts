import type { BufferAttribute, BufferGeometry, Vector3 } from "three";
import { scratchLeft, scratchRight, sectionRgb } from "./scratch";

const NONE: Float32Array = new Float32Array(0);

/** The ribbon being laid: one at a time, so its arrays are looked up once */
const ribbon = {
  positions: NONE,
  colors: NONE,

  /** The smoke's: where across, and the depth. Empty for a flame's */
  smoke: NONE,

  /** The smoke's depth through its middle at this section */
  tau: 0,
};

/**
 * The array behind one of a geometry's attributes.
 * @param geometry The geometry
 * @param name The attribute
 * @returns Its numbers, or none
 * @hot
 * @internal
 */
export const attributeArray = (
  geometry: BufferGeometry,
  name: string,
): Float32Array =>
  geometry.hasAttribute(name)
    ? (geometry.getAttribute(name).array as Float32Array)
    : NONE;

/**
 * Lay the next sections in this geometry.
 * @param geometry The trail's or the smoke's
 * @hot
 * @internal
 */
export const startRibbon = (geometry: BufferGeometry) => {
  ribbon.positions = attributeArray(geometry, "position");
  ribbon.colors = attributeArray(geometry, "color");
  ribbon.smoke = attributeArray(geometry, "smoke");
};

/** @hot */
const layCorner = (vertex: number, side: Vector3, across: number) => {
  const at = vertex * 3;
  const { positions, colors, smoke } = ribbon;

  positions[at] = side.x;
  positions[at + 1] = side.y;
  positions[at + 2] = side.z;
  colors[at] = sectionRgb[0];
  colors[at + 1] = sectionRgb[1];
  colors[at + 2] = sectionRgb[2];

  if (smoke.length > 0) {
    smoke[vertex * 2] = across;
    smoke[vertex * 2 + 1] = ribbon.tau;
  }
};

/**
 * Write a cross-section, `scratchLeft` and `scratchRight` at `sectionRgb`:
 * the end of the segment before it, and the start of the one after.
 * @param first The first vertex of the segment after it
 * @param index Which section
 * @param last The ribbon's last section
 * @param tau The smoke's depth there, if a smoke's
 * @hot
 * @internal
 */
export const laySection = (
  first: number,
  index: number,
  last: number,
  tau = 0,
) => {
  ribbon.tau = tau;

  // A segment is two triangles, corners 0 1 2 and 3 4 5: its start's left
  // at 0 and 3 and right at 5, its end's left at 1 and right at 2 and 4
  if (index > 0) {
    layCorner(first - 5, scratchLeft, 1);
    layCorner(first - 4, scratchRight, -1);
    layCorner(first - 2, scratchRight, -1);
  }

  if (index < last) {
    layCorner(first, scratchLeft, 1);
    layCorner(first + 3, scratchLeft, 1);
    layCorner(first + 5, scratchRight, -1);
  }
};

/**
 * Draw the first vertices of a mesh, and send only those to the GPU: its
 * attributes hold room for the most there may be.
 * @param geometry The mesh's geometry, just written
 * @param vertices How many
 * @hot
 * @internal
 */
export const drawLaid = (geometry: BufferGeometry, vertices: number) => {
  for (const name in geometry.attributes) {
    const attribute = geometry.getAttribute(name) as BufferAttribute;

    attribute.clearUpdateRanges();
    attribute.addUpdateRange(0, vertices * attribute.itemSize);
    attribute.needsUpdate = true;
  }

  geometry.setDrawRange(0, vertices);
};

/**
 * Draw a mesh as nothing, but draw it: one triangle of no area. Never drawn,
 * its pipeline would be built as the first flare leaves, stalling a second.
 * @param geometry The mesh's geometry
 * @hot
 * @internal
 */
export const drawNothing = (geometry: BufferGeometry) => {
  // Already: anything laid is two triangles at least
  if (geometry.drawRange.count === 3) return;

  attributeArray(geometry, "position").fill(0, 0, 9);
  drawLaid(geometry, 3);
};
