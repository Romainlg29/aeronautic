import {
  CustomBlending,
  DoubleSide,
  DynamicDrawUsage,
  Float32BufferAttribute,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  OneFactor,
  OneMinusSrcAlphaFactor,
} from "three";
import { MeshBasicNodeMaterial } from "three/webgpu";

// The quads the puffs and the lines are drawn on, one an instance
// See docs/design/core.md, "Puffs and lines"

/** A puff's corners, from its middle; a line's, x from one end to the other */
const CORNERS = {
  puff: [-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0],
  line: [0, -1, 0, 1, -1, 0, 1, 1, 0, 0, 1, 0],
} as const;

/** Each instanced attribute is four floats. */
const ITEM_SIZE = 4;

/**
 * Room for so many quads, each with these attributes of four floats.
 * @param shape What each is
 * @param count The most drawn
 * @param names The attributes
 * @returns The geometry, drawing one of nothing: its pipeline is built early
 * @internal
 */
export const createQuadGeometry = (
  shape: keyof typeof CORNERS,
  count: number,
  names: readonly string[],
): InstancedBufferGeometry => {
  const geometry = new InstancedBufferGeometry();

  geometry.setAttribute(
    "position",
    new Float32BufferAttribute([...CORNERS[shape]], 3),
  );
  geometry.setIndex([0, 1, 2, 0, 2, 3]);

  for (const name of names) {
    const written = new InstancedBufferAttribute(
      new Float32Array(Math.max(count, 1) * ITEM_SIZE),
      ITEM_SIZE,
    );

    written.setUsage(DynamicDrawUsage);
    geometry.setAttribute(name, written);
  }

  geometry.instanceCount = 1;

  return geometry;
};

/**
 * Draw the first quads, and send only those to the GPU.
 * @param geometry From `createQuadGeometry`
 * @param names Its attributes that were written
 * @param count How many. With none the first is still drawn, and must be
 *   written as nothing
 * @hot
 * @internal
 */
export const sendQuads = (
  geometry: InstancedBufferGeometry,
  names: readonly string[],
  count: number,
) => {
  const drawn = Math.max(count, 1);

  for (const name of names) {
    const written = geometry.getAttribute(name) as InstancedBufferAttribute;

    written.clearUpdateRanges();
    written.addUpdateRange(0, drawn * ITEM_SIZE);
    written.needsUpdate = true;
  }

  geometry.instanceCount = drawn;
};

/**
 * A material whose colour is added over what its alpha lets through, unlit,
 * that reads the scene's depth itself.
 * @param name Its name
 * @returns The material, with nothing in it yet
 * @internal
 */
export const createPremultipliedMaterial = (
  name: string,
): MeshBasicNodeMaterial => {
  const material = new MeshBasicNodeMaterial();

  material.name = name;
  material.transparent = true;
  material.fog = false;
  material.side = DoubleSide;
  material.depthTest = false;
  material.depthWrite = false;
  material.blending = CustomBlending;
  material.blendSrc = OneFactor;
  material.blendDst = OneMinusSrcAlphaFactor;
  material.blendSrcAlpha = OneFactor;
  material.blendDstAlpha = OneMinusSrcAlphaFactor;

  return material;
};
