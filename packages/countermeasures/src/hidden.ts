import {
  type Vector4Node,
  sceneViewZ,
  type SceneBackdrop,
} from "@aeronautic/core";
import { positionView, screenUV, select, vec4 } from "three/tsl";

// Hidden by the opaque scene, drawn in a pass of its own
// See docs/design/countermeasures.md

/**
 * A premultiplied colour, or nothing where the opaque scene is in front of
 * the fragment.
 * @param color What the fragment adds and hides
 * @param backdrop The opaque scene, from core's `createVolumePass`. Left out,
 *   the depth test does it, the mesh being drawn in the scene itself
 * @returns The colour, hidden or not
 * @internal
 */
export const unlessHidden = (
  color: Vector4Node,
  backdrop?: SceneBackdrop,
): Vector4Node =>
  backdrop
    ? (select(
        positionView.z.lessThan(
          sceneViewZ(backdrop.depth.sample(screenUV) as never),
        ),
        vec4(0),
        color,
      ) as unknown as Vector4Node)
    : color;
