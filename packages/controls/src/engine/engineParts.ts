import type { Object3D } from "three";
import type { ControlAnchor } from "../anchors";
import type { Airframe } from "../Airframe";
import type { ControlClip } from "../driveOptions";
import { nameSide } from "../surfaceNames";
import type { ControlSurface, SurfaceKind, SurfaceSide } from "../surfaceTypes";
import type { AirframeEngineOptions } from "./engineOptions";

const NOZZLE_KINDS: ReadonlySet<SurfaceKind> = new Set([
  "nozzlePitch",
  "nozzleYaw",
  "nozzlePetal",
]);
const NOZZLE_CLIP = /nozzle.*open|open.*nozzle/i;
const EXHAUST = /exhaust|nozzle_exit|jet_exit/i;

const isExhaust = (anchor: ControlAnchor): boolean =>
  anchor.kind === "exhaust" || EXHAUST.test(anchor.name);

/**
 * The sides with an engine of their own: those of the model's nozzle parts
 * and exhaust anchors.
 * @param rig The rig
 * @returns Each side, or one undefined for a single engine on the centre
 *   line; empty if the model has no engine
 * @example
 * ```tsx
 * import { Airframe, engineSides, AirframeEngine } from "@aeronautic/controls";
 * import type { Object3D } from "three";
 *
 * declare const model: Object3D;
 *
 * const rig = new Airframe(model);
 *
 * for (const side of engineSides(rig)) new AirframeEngine(rig, { side });
 * ```
 */
export const engineSides = (
  rig: Airframe,
): readonly (SurfaceSide | undefined)[] => {
  const sides = new Set<SurfaceSide>();
  let hasAny = false;

  for (const part of rig.surfaces) {
    if (!NOZZLE_KINDS.has(part.kind)) continue;

    hasAny = true;

    if (part.side !== "centre") sides.add(part.side);
  }

  for (const anchor of rig.anchors) {
    if (!isExhaust(anchor)) continue;

    hasAny = true;

    if (anchor.side !== "centre") sides.add(anchor.side);
  }

  if (sides.size > 0) return [...sides];

  return hasAny ? [undefined] : [];
};

/**
 * What a rig has of one engine.
 * @internal
 */
export type EngineParts = {
  pitch: readonly ControlSurface[];
  yaw: readonly ControlSurface[];
  petals: readonly ControlSurface[];

  /** The anchor its exhaust is at, and the node */
  anchor: ControlAnchor | undefined;
  exhaust: Object3D | null;

  /** The clip that opens its nozzle */
  clip: ControlClip | null;
};

/**
 * Find an engine's parts on a rig.
 * @param rig The rig
 * @param options Which engine
 * @returns Its parts
 * @internal
 */
export const findEngineParts = (
  rig: Airframe,
  { side, anchor: wanted }: AirframeEngineOptions,
): EngineParts => {
  const isOnSide = (of: { side: SurfaceSide }) => !side || of.side === side;
  const parts = (kind: SurfaceKind) =>
    rig.surfaces.filter((part) => part.kind === kind && isOnSide(part));
  const anchor =
    typeof wanted === "string"
      ? rig.anchor(wanted)
      : rig.anchors.find((each) => isExhaust(each) && isOnSide(each));
  const clip = [...rig.clips.values()].find(
    ({ clip: { name } }) =>
      NOZZLE_CLIP.test(name) && (!side || nameSide(name) === side),
  );

  return {
    pitch: parts("nozzlePitch"),
    yaw: parts("nozzleYaw"),
    petals: parts("nozzlePetal"),
    anchor: anchor ?? undefined,
    exhaust: typeof wanted === "object" ? wanted : (anchor?.node ?? null),
    clip: clip ?? null,
  };
};
