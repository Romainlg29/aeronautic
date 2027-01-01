import type { BufferAttribute, BufferGeometry } from "three";

// Geometry laid again each frame

const NONE: Float32Array = new Float32Array(0);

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
