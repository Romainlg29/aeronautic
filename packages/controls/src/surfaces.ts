import type { Object3D } from "three";
import { intoFrame } from "./hinges";
import { poseSurface } from "./poseSurface";
import { isNamedPart, pivotNamed } from "./surfaces/named";
import { readRigged } from "./surfaces/rigged";
import type { ControlSurface, FindSurfacesOptions } from "./surfaceTypes";

export { sideOf } from "./surfaces/sideOf";

/**
 * Find every moving part on a model.
 *
 * The rig's `CTRL_` nodes first, then panels found by their names, each given
 * a pivot at a hinge fitted to it. Every part is posed at its `rest`.
 * @param root The model
 * @param options Which way it faces, and how to look
 * @returns The parts
 * @example
 * ```tsx
 * import { findSurfaces } from "@aeronautic/controls";
 * import type { Object3D } from "three";
 *
 * declare const model: Object3D;
 *
 * const surfaces = findSurfaces(model);
 *
 * console.log(surfaces.map(({ name, kind }) => `${name}: ${kind}`));
 * ```
 */
export const findSurfaces = (
  root: Object3D,
  options: FindSurfacesOptions = {},
): ControlSurface[] => {
  const { rig = true, names = true, filter = () => true } = options;

  root.updateWorldMatrix(true, true);

  const into = intoFrame(root, options);
  const found: ControlSurface[] = [];
  const taken = new Set<Object3D>();
  const named: Object3D[] = [];

  if (rig) {
    root.traverse((node) => {
      const part = filter(node) ? readRigged(node, into) : null;

      if (!part) return;

      found.push(part);
      taken.add(node);
    });
  }

  if (names) {
    root.traverse((node) => {
      if (node === root || !filter(node) || !isNamedPart(node, taken)) return;

      named.push(node);
      taken.add(node);
    });
  }

  // Once the walk is over: a pivot changes the tree it walks
  for (const node of named) {
    const part = pivotNamed(node, into);

    if (part) found.push(part);
  }

  for (const surface of found) poseSurface(surface, surface.rest);

  return found;
};
