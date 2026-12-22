import { useAddedPart } from "@aeronautic/core/react";
import { WingVaporContext } from "./WingVapor";

// The phenomena, one by one: with any inside it, a `<WingVapor>` draws only
// those. Each is compiled in, so mounting one rebuilds the material

/**
 * The tubes trailing from the wingtips, at high lift.
 * @returns Nothing: its `<WingVapor>` draws it
 * @example
 * ```tsx
 * import { TipVortices, WingVapor } from "@aeronautic/wing-vapor/react";
 *
 * export const Pulling = () => (
 *   <WingVapor flight={{ angleOfAttackRadians: 0.3 }}>
 *     <TipVortices />
 *   </WingVapor>
 * );
 * ```
 */
export const TipVortices = (): null => {
  useAddedPart(
    WingVaporContext,
    ["TipVortices", "WingVapor"],
    () => "tipVortices",
    "",
  );

  return null;
};

/**
 * The tubes over a swept wing at a high angle of attack, and their bursting.
 * @returns Nothing: its `<WingVapor>` draws it
 * @example
 * ```tsx
 * import { LeadingEdgeVortices, WingVapor } from "@aeronautic/wing-vapor/react";
 *
 * export const Slender = () => (
 *   <WingVapor flight={{ angleOfAttackRadians: 0.3 }}>
 *     <LeadingEdgeVortices />
 *   </WingVapor>
 * );
 * ```
 */
export const LeadingEdgeVortices = (): null => {
  useAddedPart(
    WingVaporContext,
    ["LeadingEdgeVortices", "WingVapor"],
    () => "leadingEdgeVortices",
    "",
  );

  return null;
};

/**
 * The sheet over the wing's upper surface in a pull.
 * @returns Nothing: its `<WingVapor>` draws it
 * @example
 * ```tsx
 * import { WingSheet, WingVapor } from "@aeronautic/wing-vapor/react";
 *
 * export const Turning = () => (
 *   <WingVapor flight={{ angleOfAttackRadians: 0.3 }}>
 *     <WingSheet />
 *   </WingVapor>
 * );
 * ```
 */
export const WingSheet = (): null => {
  useAddedPart(WingVaporContext, ["WingSheet", "WingVapor"], () => "wing", "");

  return null;
};

/**
 * The bell round the whole aircraft near the speed of sound.
 * @returns Nothing: its `<WingVapor>` draws it
 * @example
 * ```tsx
 * import { VaporCone, WingVapor } from "@aeronautic/wing-vapor/react";
 *
 * export const Transonic = () => (
 *   <WingVapor flight={{ angleOfAttackRadians: 0.3 }}>
 *     <VaporCone />
 *   </WingVapor>
 * );
 * ```
 */
export const VaporCone = (): null => {
  useAddedPart(WingVaporContext, ["VaporCone", "WingVapor"], () => "cone", "");

  return null;
};
