import type { WingAirframe } from "./wingAirframe";

// What a wing lifts slower than sound, attached and by its vortices
// See docs/design/core.md

// Two-dimensional lift slope over 2π: a real section makes about 95 % of
// thin-airfoil theory's
const SECTION_EFFICIENCY = 0.95;

// DATCOM's lift slope is for subsonic flow; past here it is held, the
// compressible correction diverging at one
const LIFT_SLOPE_MAX_MACH = 0.9;

/**
 * The derived shape of a trapezoidal wing.
 */
export type Planform = {
  /** Including the part through the body, as lift is conventionally referred */
  areaSquareMeters: number;
  aspectRatio: number;
  taper: number;
  meanChordMeters: number;
};

/**
 * The derived shape of a wing.
 * @param airframe The airframe
 * @returns Its area, aspect ratio, taper and mean chord
 * @example
 * ```tsx
 * import { planform, type WingAirframe } from "@aeronautic/core";
 *
 * declare const airframe: WingAirframe;
 *
 * const result = planform(airframe);
 *
 * console.log(result);
 * ```
 */
export const planform = (airframe: WingAirframe): Planform => {
  const areaSquareMeters =
    (airframe.spanMeters *
      (airframe.rootChordMeters + airframe.tipChordMeters)) /
    2;

  return {
    areaSquareMeters,
    aspectRatio:
      (airframe.spanMeters * airframe.spanMeters) /
      Math.max(areaSquareMeters, 1e-6),
    taper: airframe.tipChordMeters / Math.max(airframe.rootChordMeters, 1e-6),
    meanChordMeters: areaSquareMeters / Math.max(airframe.spanMeters, 1e-6),
  };
};

/**
 * How far the line through one fraction of every chord is swept.
 * @param airframe The airframe
 * @param fraction 0 the leading edge, 1 the trailing edge
 * @returns The sweep, in radians
 * @example
 * ```tsx
 * import { sweepAt, type WingAirframe } from "@aeronautic/core";
 *
 * declare const airframe: WingAirframe;
 *
 * const result = sweepAt(airframe, 0.5);
 *
 * console.log(result);
 * ```
 */
export const sweepAt = (airframe: WingAirframe, fraction: number): number => {
  const { aspectRatio, taper } = planform(airframe);

  return Math.atan(
    Math.tan(airframe.leadingEdgeSweepRadians) -
      (4 * fraction * (1 - taper)) / (aspectRatio * (1 + taper)),
  );
};

/**
 * The attached flow's lift slope, per radian: DATCOM's (Helmbold's, swept).
 * @param airframe The airframe
 * @param mach The flight Mach number
 * @returns dC_L/dα
 * @example
 * ```tsx
 * import { liftSlope, type WingAirframe } from "@aeronautic/core";
 *
 * declare const airframe: WingAirframe;
 *
 * const result = liftSlope(airframe, 0.6);
 *
 * console.log(result);
 * ```
 */
export const liftSlope = (airframe: WingAirframe, mach: number): number => {
  const { aspectRatio } = planform(airframe);

  const capped = Math.min(Math.max(mach, 0), LIFT_SLOPE_MAX_MACH);
  const beta = Math.sqrt(1 - capped * capped);
  const halfChord = Math.tan(sweepAt(airframe, 0.5));

  return (
    (2 * Math.PI * aspectRatio) /
    (2 +
      Math.sqrt(
        ((aspectRatio * aspectRatio * beta * beta) /
          (SECTION_EFFICIENCY * SECTION_EFFICIENCY)) *
          (1 + (halfChord * halfChord) / (beta * beta)) +
          4,
      ))
  );
};

/**
 * Polhamus's two constants: the potential flow's lift and the vortices'.
 *
 * The suction a sharp leading edge would carry in attached flow is not lost
 * when the flow separates off it. It turns through ninety degrees and reappears
 * as the lift of the vortex lying over the wing.
 * @param airframe The airframe
 * @param mach The flight Mach number
 * @returns K_p and K_v
 * @example
 * ```tsx
 * import { polhamus, type WingAirframe } from "@aeronautic/core";
 *
 * declare const airframe: WingAirframe;
 *
 * const { potential, vortex } = polhamus(airframe, 0.6);
 *
 * console.log(potential, vortex);
 * ```
 */
export const polhamus = (
  airframe: WingAirframe,
  mach: number,
): { potential: number; vortex: number } => {
  const { aspectRatio } = planform(airframe);

  const potential = liftSlope(airframe, mach);

  const vortex =
    (Math.max(
      potential - (potential * potential) / (Math.PI * aspectRatio),
      0,
    ) /
      Math.max(Math.cos(airframe.leadingEdgeSweepRadians), 0.05)) *
    Math.min(Math.max(airframe.leadingEdgeSharpness, 0), 1);

  return { potential, vortex };
};

// Wentz and Kohlman's deltas (NASA CR-98737, figure 7): the angles of attack at
// which the vortex bursts at the trailing edge and at the apex, in degrees, for
// a leading edge swept 40 to 80 degrees, 5 apart
const BURST_FROM_SWEEP = 40;
const BURST_SWEEP_STEP = 5;
const BURST_TRAILING_EDGE = [3, 3, 4, 11, 13.2, 19.5, 29, 37, 38];
const BURST_APEX = [18, 21, 24.5, 28, 33, 40, 47.5, 55, 62];

const alongSweep = (degrees: readonly number[], sweepRadians: number) => {
  const steps = (sweepRadians * 180) / Math.PI - BURST_FROM_SWEEP;
  const last = degrees.length - 1;
  const at = Math.min(Math.max(steps / BURST_SWEEP_STEP, 0), last);
  const index = Math.min(Math.floor(at), last - 1);
  const from = degrees[index];

  return ((from + (degrees[index + 1] - from) * (at - index)) * Math.PI) / 180;
};

/**
 * The angles of attack at which the leading-edge vortex bursts at the trailing
 * edge, and at the apex, as Wentz and Kohlman measured on delta wings: 13° and
 * 33° for one swept 60°, 29° and 48° for a 70°.
 * @param sweepRadians The leading edge's sweep
 * @returns The two angles, in radians
 * @example
 * ```tsx
 * import { breakdownAngles } from "@aeronautic/core";
 *
 * const { trailingEdge, apex } = breakdownAngles(0.8);
 *
 * console.log(trailingEdge, apex);
 * ```
 */
export const breakdownAngles = (
  sweepRadians: number,
): { trailingEdge: number; apex: number } => ({
  trailingEdge: alongSweep(BURST_TRAILING_EDGE, sweepRadians),
  apex: alongSweep(BURST_APEX, sweepRadians),
});

/**
 * How much of a leading-edge vortex is still whole, from its apex.
 * @param airframe The airframe
 * @param angleOfAttackRadians The angle of attack
 * @returns 1 whole over the wing, 0 burst at the apex
 * @example
 * ```tsx
 * import { breakdownFraction, type WingAirframe } from "@aeronautic/core";
 *
 * declare const airframe: WingAirframe;
 *
 * const result = breakdownFraction(airframe, 0.4);
 *
 * console.log(result);
 * ```
 */
export const breakdownFraction = (
  airframe: WingAirframe,
  angleOfAttackRadians: number,
): number => {
  const { trailingEdge, apex } = breakdownAngles(
    airframe.leadingEdgeSweepRadians,
  );

  // Once over the trailing edge it leaps forward, then slows: a square root
  // passes within a twelfth of the chord of the angles measured in between
  return (
    1 -
    Math.sqrt(
      Math.min(
        Math.max(
          (angleOfAttackRadians - trailingEdge) / (apex - trailingEdge),
          0,
        ),
        1,
      ),
    )
  );
};

/**
 * How much of their lift vortices that have burst so far still make.
 * @param breakdown How much of them is whole
 * @returns The share
 * @internal
 */
export const vortexLiftLeft = (breakdown: number): number =>
  0.4 + 0.6 * breakdown;

/**
 * The lift coefficient, attached and vortex parts.
 *
 * Once the vortices burst over the wing they stop lifting, so the vortex part
 * goes with how much of them is whole: the delta's stall.
 * @param airframe The airframe
 * @param angleOfAttackRadians The angle of attack
 * @param mach The flight Mach number
 * @returns The two parts and their sum
 * @example
 * ```tsx
 * import { liftCoefficient, type WingAirframe } from "@aeronautic/core";
 *
 * declare const airframe: WingAirframe;
 *
 * const { total } = liftCoefficient(airframe, 0.3, 0.6);
 *
 * console.log(total);
 * ```
 */
export const liftCoefficient = (
  airframe: WingAirframe,
  angleOfAttackRadians: number,
  mach: number,
): { potential: number; vortex: number; total: number } =>
  liftFrom(airframe, polhamus(airframe, mach), angleOfAttackRadians);

/**
 * `liftCoefficient`, for Polhamus's constants already worked out.
 * @param airframe The airframe
 * @param constants Its `polhamus` at the Mach number
 * @param angleOfAttackRadians The angle of attack
 * @returns The two parts and their sum
 * @internal
 */
export const liftFrom = (
  airframe: WingAirframe,
  constants: { potential: number; vortex: number },
  angleOfAttackRadians: number,
): { potential: number; vortex: number; total: number } => {
  const { potential: kP, vortex: kV } = constants;

  const alpha = angleOfAttackRadians;
  const sin = Math.sin(alpha);
  const cos = Math.cos(alpha);

  const potential = kP * sin * cos * cos;

  // Signed, so a negative pull sheds its vortices under the wing,
  // and still lifts the right way
  const whole = vortexLiftLeft(breakdownFraction(airframe, Math.abs(alpha)));
  const vortex = kV * sin * Math.abs(sin) * cos * whole;

  return { potential, vortex, total: potential + vortex };
};
