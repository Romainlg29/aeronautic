import { AIR_GAMMA } from "@aeronautic/core";
import { compressibilityBeta, criticalPressure } from "./aerodynamics";
import { mostDeficit } from "./field/wingSheet";
import { smoothstep } from "./math";
import {
  CONE_REACH,
  SHOCK_TRAVEL,
  WING_FIELD_HEIGHT,
  WING_HEIGHT_MIN_BETA,
} from "./vaporConstants";
import type { VaporField } from "./vaporTypes";

/**
 * What the shader would otherwise work out at every sample: everything in the
 * wing's and the cone's compressible corrections that only the Mach number
 * sets.
 */
export type VaporConstants = {
  /** (γ/2) M², turning a pressure coefficient into a deficit */
  wingScale: number;

  /** The normal flow's critical pressure, β and Kármán–Tsien's M²/2(1+β) */
  wingSonic: number;
  wingBeta: number;
  wingKt: number;

  /** The most deficit its pocket can reach */
  wingCap: number;

  /** How high its field reaches, in chords */
  wingReach: number;

  /**
   * How far aft of its sonic point the shock has been pushed, as a share of
   * what is left of the chord; and 1 once the normal flow is supersonic
   */
  wingTravel: number;
  wingSupersonic: number;

  /** The same for the body */
  coneScale: number;
  coneBeta: number;
  coneKt: number;
  coneCap: number;

  /** How far out its field reaches, in metres */
  coneReachMeters: number;
};

/**
 * Work out the shader's per-frame constants from a field.
 * @param field The field
 * @returns The constants
 * @example
 * ```tsx
 * import { vaporConstants } from "@aeronautic/wing-vapor/physics";
 * import type { VaporField } from "@aeronautic/wing-vapor/nodes";
 *
 * declare const field: VaporField;
 *
 * const result = vaporConstants(field);
 *
 * console.log(result);
 * ```
 */
export const vaporConstants = (field: VaporField): VaporConstants => {
  const wingMach = field.normalMach;
  const wingBeta = compressibilityBeta(wingMach);
  const coneBeta = compressibilityBeta(field.mach);

  return {
    wingScale: (AIR_GAMMA / 2) * wingMach * wingMach,
    wingSonic: criticalPressure(wingMach),
    wingBeta,
    wingKt: (wingMach * wingMach) / (2 * (1 + wingBeta)),
    wingCap: mostDeficit(wingMach),
    wingReach: WING_FIELD_HEIGHT / Math.max(wingBeta, WING_HEIGHT_MIN_BETA),
    wingTravel: SHOCK_TRAVEL * smoothstep(0.75, 1, wingMach),
    wingSupersonic: wingMach >= 1 ? 1 : 0,

    coneScale: (AIR_GAMMA / 2) * field.mach * field.mach,
    coneBeta,
    coneKt: (field.mach * field.mach) / (2 * (1 + coneBeta)),
    coneCap: mostDeficit(field.mach),
    coneReachMeters: (CONE_REACH * field.bodyLengthMeters) / coneBeta,
  };
};
