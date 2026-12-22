import { BufferGeometry, Float32BufferAttribute } from "three";
import {
  CustomBlending,
  MeshBasicNodeMaterial,
  OneFactor,
  OneMinusSrcAlphaFactor,
} from "three/webgpu";
import type { Vector4Node, Vector3Node, SceneBackdrop } from "@aeronautic/core";
import { attribute, vec4 } from "three/tsl";
import { unlessHidden } from "./hidden";

// The flame's trail
// See docs/design/countermeasures.md

/**
 * The ribbon's segments: an e-fold of the light over each one and a half
 * @internal
 */
export const TRAIL_SEGMENTS = 4;

/**
 * How many e-folds of the light are drawn: all but 5 % of it
 * @internal
 */
export const TRAIL_E_FOLDS = 3;

/**
 * The cooling colours' table: a step a fifth of a segment's e-folds, the
 * colour moving less than the eye tells apart between two
 * @internal
 */
export const TRAIL_COLOR_STEPS = 24;

/**
 * Vertices a trail: two triangles a segment
 * @internal
 */
export const TRAIL_VERTICES = TRAIL_SEGMENTS * 6;

/**
 * The trails' ribbons, rewritten each frame.
 * @param count How many flares
 * @returns The geometry: positions in the group's frame, and luminances
 * @internal
 */
export const createTrailGeometry = (count: number): BufferGeometry => {
  const geometry = new BufferGeometry();
  const vertices = Math.max(count, 1) * TRAIL_VERTICES;

  for (const name of ["position", "color"]) {
    geometry.setAttribute(
      name,
      new Float32BufferAttribute(new Float32Array(vertices * 3), 3),
    );
  }

  geometry.setDrawRange(0, 0);

  return geometry;
};

/**
 * The trails' material: each vertex's luminance in the scene's units, added
 * over what is behind, hidden by what is in front.
 * @param backdrop The opaque scene, when drawn in core's volume pass
 * @returns The material
 * @internal
 */
export const createTrailMaterial = (
  backdrop?: SceneBackdrop,
): MeshBasicNodeMaterial => {
  const material = new MeshBasicNodeMaterial({
    transparent: true,
    depthWrite: false,
    fog: false,
  });

  material.fragmentNode = unlessHidden(
    vec4(
      attribute("color", "vec3") as unknown as Vector3Node,
      0,
    ) as unknown as Vector4Node,
    backdrop,
  );
  material.blending = CustomBlending;
  material.blendSrc = OneFactor;
  material.blendDst = OneMinusSrcAlphaFactor;
  material.blendSrcAlpha = OneFactor;
  material.blendDstAlpha = OneMinusSrcAlphaFactor;

  return material;
};
