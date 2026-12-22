import { devWarn } from "@aeronautic/core";
import { createPortal } from "@react-three/fiber";
import type { ReactNode, FC } from "react";
import type { ControlAnchor } from "../anchors";
import type { ControlSurface } from "../surfaceTypes";
import { useAirframe } from "./Airframe";

/**
 * One part of the nearest `<Airframe>`, by name: its limits, its extras and
 * its node.
 * @param name The node's name, as `CTRL_Rudder_L`
 * @returns The part, once the rig is there
 * @example
 * ```tsx
 * import { usePart } from "@aeronautic/controls/react";
 *
 * export const RudderName = () => {
 *   const rudder = usePart("Rudder_L");
 *
 *   return <>{rudder?.name ?? "no rudder"}</>;
 * };
 * ```
 */
export const usePart = (name: string): ControlSurface | null => {
  const rig = useAirframe();
  const part = rig?.surface(name) ?? null;

  if (rig && !part) {
    devWarn(
      `part:${name}`,
      `usePart("${name}"): no part of the model has that name. ` +
        `Its parts are: ${rig.surfaces.map((surface) => surface.name).join(", ") || "none"}.`,
    );
  }

  return part;
};

/**
 * One anchor of the nearest `<Airframe>`, by name: its kind, its extras and
 * its node.
 * @param name The node's name, as `FX_Gun_Muzzle_R`
 * @returns The anchor, once the rig is there
 * @example
 * ```tsx
 * import { useAnchor } from "@aeronautic/controls/react";
 *
 * export const HasAnchor = () => {
 *   const anchor = useAnchor("FX_Nozzle_L");
 *
 *   return <>{anchor === null ? "missing" : "found"}</>;
 * };
 * ```
 */
export const useAnchor = (name: string): ControlAnchor | null => {
  const rig = useAirframe();
  const anchor = rig?.anchor(name) ?? null;

  if (rig && !anchor) {
    devWarn(
      `anchor:${name}`,
      `useAnchor("${name}"): no anchor of the model has that name. ` +
        `Its anchors are: ${rig.anchors.map((found) => found.name).join(", ") || "none"}.`,
    );
  }

  return anchor;
};

/**
 * Props for `<Attach>`.
 */
export type AttachProps = {
  /** A part, by name: the children move with it */
  part?: string;

  /** Or an anchor, by name, as `FX_Gun_Muzzle_R` */
  anchor?: string;

  children?: ReactNode;
};

/**
 * Put things on a part or an anchor of the model, in its frame, so they move
 * with it.
 * @param props Where, and what
 * @returns The children, there
 * @example
 * ```tsx
 * import { Airframe, Attach } from "@aeronautic/controls/react";
 * import type { Object3D } from "three";
 *
 * export const Jet = ({ model }: { model: Object3D }) => (
 *   <Airframe object={model}>
 *     <Attach part="Rudder_L">
 *       <pointLight />
 *     </Attach>
 *   </Airframe>
 * );
 * ```
 */
export const Attach: FC<AttachProps> = ({ part, anchor, children }) => {
  const rig = useAirframe();

  if (rig && part !== undefined && !rig.surface(part)) {
    devWarn(
      `attach:part:${part}`,
      `<Attach part="${part}">: no part of the model has that name.`,
    );
  }

  if (rig && anchor !== undefined && !rig.anchor(anchor)) {
    devWarn(
      `attach:anchor:${anchor}`,
      `<Attach anchor="${anchor}">: no anchor of the model has that name.`,
    );
  }

  const node =
    (part !== undefined ? rig?.surface(part)?.node : undefined) ??
    (anchor !== undefined ? rig?.anchor(anchor)?.node : undefined);

  return node ? createPortal(children, node) : null;
};
