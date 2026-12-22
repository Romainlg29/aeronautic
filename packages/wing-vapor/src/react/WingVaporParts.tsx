import { useLayoutEffect, type FC } from "react";
import type { VaporEffects } from "../types";
import { useParentWingVapor } from "./wingVaporStore";

// The phenomena, one by one: each is drawn while it is mounted. They are
// compiled in, so mounting one rebuilds the material

const usePhenomenon = (part: string, phenomenon: keyof VaporEffects) => {
  const vapor = useParentWingVapor(part);

  useLayoutEffect(() => {
    vapor.setPhenomenon(phenomenon, true);

    return () => vapor.setPhenomenon(phenomenon, false);
  }, [vapor, phenomenon]);
};

/**
 * The tubes trailing from the wingtips, at high lift.
 * @returns Nothing: its `<WingVapor>` draws it
 * @example
 * ```tsx
 * import { WingVapor, WingVaporTipVortices } from "@aeronautic/wing-vapor/react";
 *
 * export const Pulling = () => (
 *   <WingVapor angleOfAttackRadians={0.3}>
 *     <WingVaporTipVortices />
 *   </WingVapor>
 * );
 * ```
 */
export const WingVaporTipVortices = (): null => {
  usePhenomenon("WingVaporTipVortices", "tipVortices");

  return null;
};

/**
 * The tubes over a swept wing at a high angle of attack, and their bursting.
 * @returns Nothing: its `<WingVapor>` draws it
 * @example
 * ```tsx
 * import { WingVapor, WingVaporLeadingEdgeVortices } from "@aeronautic/wing-vapor/react";
 *
 * export const Pulling = () => (
 *   <WingVapor angleOfAttackRadians={0.3}>
 *     <WingVaporLeadingEdgeVortices />
 *   </WingVapor>
 * );
 * ```
 */
export const WingVaporLeadingEdgeVortices = (): null => {
  usePhenomenon("WingVaporLeadingEdgeVortices", "leadingEdgeVortices");

  return null;
};

/**
 * The sheet over the wing's upper surface in a pull.
 * @returns Nothing: its `<WingVapor>` draws it
 * @example
 * ```tsx
 * import { WingVapor, WingVaporSheet } from "@aeronautic/wing-vapor/react";
 *
 * export const Pulling = () => (
 *   <WingVapor angleOfAttackRadians={0.3}>
 *     <WingVaporSheet />
 *   </WingVapor>
 * );
 * ```
 */
export const WingVaporSheet = (): null => {
  usePhenomenon("WingVaporSheet", "wingSheet");

  return null;
};

/**
 * The bell round the whole aircraft near the speed of sound.
 * @returns Nothing: its `<WingVapor>` draws it
 * @example
 * ```tsx
 * import { WingVapor, WingVaporCone } from "@aeronautic/wing-vapor/react";
 *
 * export const Pulling = () => (
 *   <WingVapor angleOfAttackRadians={0.3}>
 *     <WingVaporCone />
 *   </WingVapor>
 * );
 * ```
 */
export const WingVaporCone = (): null => {
  usePhenomenon("WingVaporCone", "cone");

  return null;
};

/**
 * The vapour's own shadow on itself, a second march towards the sun.
 * @returns Nothing: its `<WingVapor>` draws it
 * @example
 * ```tsx
 * import { WingVapor, WingVaporSelfShadow, WingVaporSheet } from "@aeronautic/wing-vapor/react";
 *
 * export const Pulling = () => (
 *   <WingVapor angleOfAttackRadians={0.3}>
 *     <WingVaporSheet />
 *     <WingVaporSelfShadow />
 *   </WingVapor>
 * );
 * ```
 */
export const WingVaporSelfShadow = (): null => {
  usePhenomenon("WingVaporSelfShadow", "selfShadow");

  return null;
};

/**
 * What a `<WingVapor>` draws when it is given no children: every phenomenon,
 * and its shadow. Put it beside a `<WingVaporCapture>`.
 * @returns The five parts
 * @example
 * ```tsx
 * import {
 *   WingVapor,
 *   WingVaporCapture,
 *   WingVaporDefaults,
 * } from "@aeronautic/wing-vapor/react";
 * import type { Object3D } from "three";
 *
 * export const Vapor = ({ model }: { model: Object3D }) => (
 *   <WingVapor>
 *     <WingVaporCapture object={model} />
 *     <WingVaporDefaults />
 *   </WingVapor>
 * );
 * ```
 */
export const WingVaporDefaults: FC = () => (
  <>
    <WingVaporTipVortices />
    <WingVaporLeadingEdgeVortices />
    <WingVaporSheet />
    <WingVaporCone />
    <WingVaporSelfShadow />
  </>
);
