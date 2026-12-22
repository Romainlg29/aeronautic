import { devWarn } from "@aeronautic/core";
import { createPortal } from "@react-three/fiber";
import type { ReactNode, FC } from "react";
import type { ControlAnchor } from "../anchors";
import type { ControlSurface } from "../surfaceTypes";
import { useAirframe, useParentAirframe } from "./airframeStore";

/**
 * One part of the nearest `<Airframe>`, by name: its limits, its extras and
 * its node.
 * @param name The node's name, as `CTRL_Rudder_L`
 * @returns The part, or null when the model has none of that name
 * @example
 * ```tsx
 * import { useAirframePart } from "@aeronautic/controls/react";
 *
 * export const RudderName = () => {
 *   const rudder = useAirframePart("Rudder_L");
 *
 *   return <>{rudder?.name ?? "no rudder"}</>;
 * };
 * ```
 */
export const useAirframePart = (name: string): ControlSurface | null => {
  const airframe = useAirframe();
  const part = airframe.surface(name) ?? null;

  if (!part) {
    devWarn(
      `part:${name}`,
      `useAirframePart("${name}"): no part of the model has that name. ` +
        `Its parts are: ${airframe.surfaces.map((surface) => surface.name).join(", ") || "none"}.`,
    );
  }

  return part;
};

/**
 * One anchor of the nearest `<Airframe>`, by name: its kind, its extras and
 * its node.
 * @param name The node's name, as `FX_Gun_Muzzle_R`
 * @returns The anchor, or null when the model has none of that name
 * @example
 * ```tsx
 * import { useAirframeAnchor } from "@aeronautic/controls/react";
 *
 * export const HasAnchor = () => {
 *   const anchor = useAirframeAnchor("FX_Nozzle_L");
 *
 *   return <>{anchor === null ? "missing" : "found"}</>;
 * };
 * ```
 */
export const useAirframeAnchor = (name: string): ControlAnchor | null => {
  const airframe = useAirframe();
  const anchor = airframe.anchor(name) ?? null;

  if (!anchor) {
    devWarn(
      `anchor:${name}`,
      `useAirframeAnchor("${name}"): no anchor of the model has that name. ` +
        `Its anchors are: ${airframe.anchors.map((found) => found.name).join(", ") || "none"}.`,
    );
  }

  return anchor;
};

/**
 * Props for `<AirframeAttach>`.
 */
export type AirframeAttachProps = {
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
 * import { Airframe, AirframeAttach } from "@aeronautic/controls/react";
 * import type { Object3D } from "three";
 *
 * export const Jet = ({ model }: { model: Object3D }) => (
 *   <Airframe object={model}>
 *     <AirframeAttach part="Rudder_L">
 *       <pointLight />
 *     </AirframeAttach>
 *   </Airframe>
 * );
 * ```
 */
export const AirframeAttach: FC<AirframeAttachProps> = ({
  part,
  anchor,
  children,
}) => {
  const airframe = useParentAirframe("AirframeAttach");

  if (part !== undefined && !airframe.surface(part)) {
    devWarn(
      `attach:part:${part}`,
      `<AirframeAttach part="${part}">: no part of the model has that name.`,
    );
  }

  if (anchor !== undefined && !airframe.anchor(anchor)) {
    devWarn(
      `attach:anchor:${anchor}`,
      `<AirframeAttach anchor="${anchor}">: no anchor of the model has that name.`,
    );
  }

  const node =
    (part !== undefined ? airframe.surface(part)?.node : undefined) ??
    (anchor !== undefined ? airframe.anchor(anchor)?.node : undefined);

  return node ? createPortal(children, node) : null;
};
