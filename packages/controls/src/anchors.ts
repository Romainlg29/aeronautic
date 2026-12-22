import type { Object3D } from "three";
import { intoFrame } from "./hinges";
import type { SurfaceSide, FindSurfacesOptions } from "./surfaceTypes";
import { sideOf } from "./surfaces";

/**
 * A point a model marks for an effect: an exhaust, a gun's muzzle, a wingtip.
 */
export type ControlAnchor = {
  /** The node's name, as `FX_Exhaust_L` */
  readonly name: string;

  /** Its `fx_kind`, as `exhaust`, or else its name after `FX_`, lower case */
  readonly kind: string;

  readonly side: SurfaceSide;

  readonly node: Object3D;

  /** Everything else its extras say, as a gun's `rate_rpm_hint` */
  readonly extras: Readonly<Record<string, unknown>>;
};

/**
 * Find the points a model marks for effects: nodes with an `fx_kind` extra,
 * or named `FX_`.
 * @param root The model
 * @param options Which way it faces, and which nodes to consider
 * @returns The anchors, in the order found
 * @example
 * ```tsx
 * import { findAnchors } from "@aeronautic/controls";
 * import type { Object3D } from "three";
 *
 * declare const model: Object3D;
 *
 * const anchors = findAnchors(model);
 *
 * console.log(anchors.map(({ name }) => name));
 * ```
 */
export const findAnchors = (
  root: Object3D,
  options: FindSurfacesOptions = {},
): ControlAnchor[] => {
  root.updateWorldMatrix(true, true);

  const into = intoFrame(root, options);
  const { filter: keeps } = options;
  const found: ControlAnchor[] = [];

  root.traverse((node) => {
    const extras = node.userData as Record<string, unknown>;
    const marked = typeof extras.fx_kind === "string";

    if (!marked && !node.name.startsWith("FX_")) return;
    if (keeps?.(node) === false) return;

    const { fx_kind: _kind, name: _name, ...restOf } = extras;
    const kind = marked
      ? (extras.fx_kind as string)
      : node.name
          .slice(3)
          .replace(/[._]?(L|R|C|Left|Right|Centre|Center)?(\.\d+)?$/, "")
          .replaceAll(/(?<=[a-z])(?=[A-Z])/g, "_")
          .toLowerCase();

    found.push({
      name: node.name,
      kind,
      side: sideOf(node.name, node, into),
      node,
      extras: restOf,
    });
  });

  return found;
};
