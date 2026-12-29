import { STANDARD_GRAVITY, AIR_GAMMA, type MoistAir } from "@aeronautic/core";
import { readLift, type LiftTable } from "./liftTable";
import type { SolvedLoading } from "./solved/SolvedLoading";
import type { VaporAirframe, VaporFlight } from "./types";

// What the wing does to the air, in the handful of numbers the vapour needs
// See docs/design/wing-vapor.md

// Two-dimensional lift slope over 2π: a real section makes about 95 % of
// thin-airfoil theory's
const SECTION_EFFICIENCY = 0.95;

// DATCOM's lift slope is for subsonic flow; past here it is held, the
// compressible correction diverging at one
const LIFT_SLOPE_MAX_MACH = 0.9;

// How far apart the trailing vortices sit, as a share of the span, once the
// sheet has rolled up behind an elliptically loaded wing: π/4
/** @internal */
export const VORTEX_SPACING = Math.PI / 4;

// Where along the semispan a leading-edge vortex lies, as a share of the
// local semispan, and so where its lift acts. About 0.6 to 0.7 on a delta
/** @internal */
export const LEADING_EDGE_VORTEX_SPAN = 0.7;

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
 * import { defaultVaporAirframe } from "@aeronautic/wing-vapor";
 * import { planform } from "@aeronautic/wing-vapor/physics";
 *
 * const result = planform(defaultVaporAirframe());
 *
 * console.log(result);
 * ```
 */
export const planform = (airframe: VaporAirframe): Planform => {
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
 * import { defaultVaporAirframe } from "@aeronautic/wing-vapor";
 * import { sweepAt } from "@aeronautic/wing-vapor/physics";
 *
 * const result = sweepAt(defaultVaporAirframe(), 0.5);
 *
 * console.log(result);
 * ```
 */
export const sweepAt = (airframe: VaporAirframe, fraction: number): number => {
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
 * import { defaultVaporAirframe } from "@aeronautic/wing-vapor";
 * import { liftSlope } from "@aeronautic/wing-vapor/physics";
 *
 * const result = liftSlope(defaultVaporAirframe(), 0.6);
 *
 * console.log(result);
 * ```
 */
export const liftSlope = (airframe: VaporAirframe, mach: number): number => {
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
 * import { defaultVaporAirframe } from "@aeronautic/wing-vapor";
 * import { polhamus } from "@aeronautic/wing-vapor/physics";
 *
 * const { potential, vortex } = polhamus(defaultVaporAirframe(), 0.6);
 *
 * console.log(potential, vortex);
 * ```
 */
export const polhamus = (
  airframe: VaporAirframe,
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
 * import { breakdownAngles } from "@aeronautic/wing-vapor/physics";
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
 * import { defaultVaporAirframe } from "@aeronautic/wing-vapor";
 * import { breakdownFraction } from "@aeronautic/wing-vapor/physics";
 *
 * const result = breakdownFraction(defaultVaporAirframe(), 0.4);
 *
 * console.log(result);
 * ```
 */
export const breakdownFraction = (
  airframe: VaporAirframe,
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
 * import { defaultVaporAirframe } from "@aeronautic/wing-vapor";
 * import { liftCoefficient } from "@aeronautic/wing-vapor/physics";
 *
 * const { total } = liftCoefficient(defaultVaporAirframe(), 0.3, 0.6);
 *
 * console.log(total);
 * ```
 */
export const liftCoefficient = (
  airframe: VaporAirframe,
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
 */
const liftFrom = (
  airframe: VaporAirframe,
  constants: { potential: number; vortex: number },
  angleOfAttackRadians: number,
): { potential: number; vortex: number; total: number } => {
  const { potential: kP, vortex: kV } = constants;

  const alpha = angleOfAttackRadians;
  const sin = Math.sin(alpha);
  const cos = Math.cos(alpha);

  const potential = kP * sin * cos * cos;

  // Signed, so a negative pull sheds its vortices under the wing, which this
  // draws no vapour for, but lifts the right way
  const whole = vortexLiftLeft(breakdownFraction(airframe, Math.abs(alpha)));
  const vortex = kV * sin * Math.abs(sin) * cos * whole;

  return { potential, vortex, total: potential + vortex };
};

/**
 * A captured lift, split between the wing and its vortices as the fitted wing
 * splits its own: a table only has the sum.
 */
const liftAs = (
  estimated: { potential: number; vortex: number; total: number },
  total: number,
) => {
  const isAlike = estimated.total * total > 0;
  const vortex = isAlike ? (total * estimated.vortex) / estimated.total : 0;

  return { potential: total - vortex, vortex, total };
};

/**
 * Everything about one moment of flight the vapour is drawn from.
 */
export type FlightState = {
  mach: number;
  dynamicPressurePascals: number;

  liftCoefficient: number;
  potentialLiftCoefficient: number;
  vortexLiftCoefficient: number;

  liftNewtons: number;

  /** Lift over weight, for the mass the airframe gives */
  loadFactor: number;

  /**
   * The bound circulation, the strength of the pair of trailing vortices
   * once the sheet behind the wing has rolled up, square metres per second
   */
  tipCirculation: number;

  /** What each leading-edge vortex has gathered by the end of the edge */
  leadingEdgeCirculation: number;

  /** How much of the leading-edge vortex is whole, 1 to 0 */
  breakdown: number;
};

/**
 * The lift, its circulation and its vortices, at one moment of flight.
 * @param airframe The airframe
 * @param flight Its speed and angle of attack
 * @param air The air it flies through
 * @param table What it lifts, captured ahead of time, over the fitted wing's
 * @returns The state
 * @example
 * ```tsx
 * import { defaultVaporAirframe, defaultVaporFlight } from "@aeronautic/wing-vapor";
 * import { flightState } from "@aeronautic/wing-vapor/physics";
 * import type { MoistAir } from "@aeronautic/core";
 *
 * declare const air: MoistAir;
 *
 * const result = flightState(defaultVaporAirframe(), defaultVaporFlight(), air);
 *
 * console.log(result);
 * ```
 */
export const flightState = (
  airframe: VaporAirframe,
  flight: VaporFlight,
  air: MoistAir,
  table?: LiftTable | null,
): FlightState => {
  const mach = machOf(flight, air);
  const { areaSquareMeters } = planform(airframe);
  const estimated = liftCoefficient(
    airframe,
    flight.angleOfAttackRadians,
    mach,
  );
  const lift = table
    ? liftAs(
        estimated,
        readLift(table, flight.angleOfAttackRadians, mach) /
          Math.max(areaSquareMeters, 1e-6),
      )
    : estimated;

  return stateOf(airframe, flight, air, lift);
};

/**
 * The same where the flow round the wing was solved: the lift with what the
 * controls add, the vortices' own share of it, and the strengths that follow
 * from where both are.
 * @param airframe The airframe
 * @param flight Its speed and angle of attack
 * @param air The air it flies through
 * @param solved Its lift along the span, worked out here for this moment
 * @returns The state
 * @internal
 */
export const solvedFlightState = (
  airframe: VaporAirframe,
  flight: VaporFlight,
  air: MoistAir,
  solved: SolvedLoading,
): FlightState => {
  solved.follow(flight, machOf(flight, air));

  const area = Math.max(planform(airframe).areaSquareMeters, 1e-6);
  const total = solved.liftSquareMeters / area;
  const vortex = solved.vortexSquareMeters / area;
  const half = Math.max(flight.airspeedMetersPerSecond, 0) / 2;
  const { spanMeters } = solved.path;

  return {
    ...stateOf(airframe, flight, air, {
      potential: total - vortex,
      vortex,
      total,
    }),

    // Kutta and Joukowski for one metre of the span: Γ = V (c c_l) / 2, and
    // the pair has all that is bound where that is the most
    tipCirculation: half * solved.peakMeters,
    leadingEdgeCirculation:
      (half * Math.max(solved.vortexSquareMeters, 0)) /
      (2 * Math.max(spanMeters.at(-1)!, 1e-3)),
  };
};

const machOf = (flight: VaporFlight, air: MoistAir): number =>
  Math.max(flight.airspeedMetersPerSecond, 0) / air.soundMetersPerSecond;

/** The state that a lift makes */
const stateOf = (
  airframe: VaporAirframe,
  flight: VaporFlight,
  air: MoistAir,
  lift: { potential: number; vortex: number; total: number },
): FlightState => {
  const speed = Math.max(flight.airspeedMetersPerSecond, 0);
  const dynamicPressure =
    0.5 * air.densityKilogramsPerCubicMeter * speed * speed;
  const { areaSquareMeters } = planform(airframe);
  const liftNewtons = dynamicPressure * areaSquareMeters * lift.total;

  const span = Math.max(airframe.spanMeters, 1e-3);

  // Kutta–Joukowski over the rolled-up pair: L = ρ V Γ b'
  const tipCirculation =
    speed > 0
      ? Math.abs(liftNewtons) /
        (air.densityKilogramsPerCubicMeter * speed * VORTEX_SPACING * span)
      : 0;

  // In slender-wing theory the lift is the rate the crossflow's impulse grows
  // at, ρ V Γ times the pair's spacing: so the vortex lift fixes how strong
  // the leading-edge vortices are by the time they leave the edge
  const leadingEdgeCirculation =
    (speed * areaSquareMeters * Math.max(lift.vortex, 0)) /
    (2 * LEADING_EDGE_VORTEX_SPAN * span);

  return {
    mach: machOf(flight, air),
    dynamicPressurePascals: dynamicPressure,
    liftCoefficient: lift.total,
    potentialLiftCoefficient: lift.potential,
    vortexLiftCoefficient: lift.vortex,
    liftNewtons,
    loadFactor:
      liftNewtons / (Math.max(airframe.massKilograms, 1) * STANDARD_GRAVITY),
    tipCirculation,
    leadingEdgeCirculation,
    breakdown: breakdownFraction(
      airframe,
      Math.abs(flight.angleOfAttackRadians),
    ),
  };
};

/**
 * The angle of attack that pulls a given load factor.
 *
 * What a flight model usually knows is the g, not the angle; this inverts the
 * lift curve for it. Past the most the wing can lift it returns the angle of
 * that maximum: the wing is stalled, and pulls no harder.
 * @param airframe The airframe, its mass included
 * @param loadFactor Lift over weight
 * @param airspeedMetersPerSecond True airspeed
 * @param air The air
 * @returns The angle of attack, in radians
 * @example
 * ```tsx
 * import { defaultVaporAirframe } from "@aeronautic/wing-vapor";
 * import { angleOfAttackForLoad } from "@aeronautic/wing-vapor/physics";
 * import type { MoistAir } from "@aeronautic/core";
 *
 * declare const air: MoistAir;
 *
 * const result = angleOfAttackForLoad(defaultVaporAirframe(), 6, 220, air);
 *
 * console.log(result);
 * ```
 */
export const angleOfAttackForLoad = (
  airframe: VaporAirframe,
  loadFactor: number,
  airspeedMetersPerSecond: number,
  air: MoistAir,
): number => {
  // The speed is the same at every angle tried: what follows from it, as
  // `flightState` has it, is worked out once
  const speed = Math.max(airspeedMetersPerSecond, 0);
  const constants = polhamus(airframe, speed / air.soundMetersPerSecond);
  const forceNewtons =
    0.5 *
    air.densityKilogramsPerCubicMeter *
    speed *
    speed *
    planform(airframe).areaSquareMeters;
  const weightNewtons = Math.max(airframe.massKilograms, 1) * STANDARD_GRAVITY;
  const liftOf = (alpha: number) =>
    (forceNewtons * liftFrom(airframe, constants, alpha).total) / weightNewtons;

  const sign = Math.sign(loadFactor) || 1;
  const wanted = Math.abs(loadFactor);

  // Find the stall first: the lift curve rises to it and no further
  let top = 0;
  let best = 0;

  for (let degrees = 1; degrees <= 50; degrees++) {
    const alpha = (degrees * Math.PI) / 180;
    const load = liftOf(alpha);

    if (load > best) {
      best = load;
      top = alpha;
    }
  }

  if (wanted >= best) {
    return sign * top;
  }

  let low = 0;
  let high = top;

  for (let iteration = 0; iteration < 40; iteration++) {
    const middle = (low + high) / 2;

    if (liftOf(middle) < wanted) {
      low = middle;
    } else {
      high = middle;
    }
  }

  return (sign * (low + high)) / 2;
};

/**
 * The Kármán–Tsien compressibility correction.
 *
 * Better than Prandtl–Glauert's where it matters here, at strong suction
 * near the speed of sound. Its β is held off zero, where any linear theory
 * diverges and the real flow does not.
 * @param incompressible The pressure coefficient at low speed
 * @param mach The Mach number the flow meets it at
 * @returns The pressure coefficient at that Mach number
 * @example
 * ```tsx
 * import { karmanTsien } from "@aeronautic/wing-vapor/physics";
 *
 * const result = karmanTsien(-0.8, 0.6);
 *
 * console.log(result);
 * ```
 */
export const karmanTsien = (incompressible: number, mach: number): number => {
  const beta = compressibilityBeta(mach);

  const denominator =
    beta + ((mach * mach) / (1 + beta)) * (incompressible / 2);

  return incompressible / Math.max(denominator, beta * 0.5);
};

// The least β any compressible correction is allowed, transonic flow being
// nonlinear and finite where linear theory has a pole
/** @internal */
const MIN_BETA = 0.15;

/**
 * √|1 - M²|, held off zero.
 * @param mach The Mach number
 * @returns β
 * @internal
 */
export const compressibilityBeta = (mach: number): number =>
  Math.max(Math.sqrt(Math.abs(1 - mach * mach)), MIN_BETA);

/**
 * Keep a function of the Mach number's last answer: the field is evaluated at
 * hundreds of points a frame, all at one Mach number.
 * @param of The function
 * @returns It, worked out only when the Mach number changes
 * @internal
 */
export const oncePerMach = (
  of: (mach: number) => number,
): ((mach: number) => number) => {
  let last = Number.NaN;
  let answer = 0;

  return (mach) => {
    if (mach !== last) {
      last = mach;
      answer = of(mach);
    }

    return answer;
  };
};

/**
 * The pressure coefficient at which the flow is locally sonic.
 * @param mach The free stream's Mach number
 * @returns C_p*
 * @example
 * ```tsx
 * import { criticalPressure } from "@aeronautic/wing-vapor/physics";
 *
 * const result = criticalPressure(0.8);
 *
 * console.log(result);
 * ```
 */
export const criticalPressure = oncePerMach((mach: number): number => {
  const m2 = Math.max(mach * mach, 1e-6);
  const gamma = AIR_GAMMA;

  return (
    (2 / (gamma * m2)) *
    (((2 + (gamma - 1) * m2) / (gamma + 1)) ** (gamma / (gamma - 1)) - 1)
  );
});

/**
 * A pressure coefficient as a pressure ratio.
 * @param coefficient C_p
 * @param mach The free stream's Mach number
 * @returns p over the free stream's
 * @example
 * ```tsx
 * import { pressureRatio } from "@aeronautic/wing-vapor/physics";
 *
 * const result = pressureRatio(-1.2, 0.8);
 *
 * console.log(result);
 * ```
 */
export const pressureRatio = (coefficient: number, mach: number): number =>
  1 + (AIR_GAMMA / 2) * mach * mach * coefficient;
