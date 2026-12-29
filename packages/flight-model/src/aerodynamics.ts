import {
  breakdownAngles,
  liftSlope,
  planform,
  polhamus,
  sweepAt,
} from "@aeronautic/wing-vapor/physics";
import type { VaporAirframe } from "@aeronautic/wing-vapor";
import { smoothstep, SUBSONIC, SUPERSONIC, supersonicShare } from "./regime";
import { MACH_STEP, MACH_STEPS } from "./types";

// A lifting surface's lift and drag at every Mach number, as tables
// See docs/design/flight-model.md

/**
 * The complete elliptic integral of the second kind, from its complementary
 * modulus, by the arithmetic-geometric mean.
 * @param complement √(1 - k²), 0 to 1
 * @returns E(k), 1 to π/2
 * @internal
 */
export const ellipticE = (complement: number): number => {
  let arithmetic = 1;
  let geometric = Math.min(Math.max(complement, 1e-9), 1);
  let sum = (1 - geometric * geometric) / 2;
  let power = 0.5;

  while (arithmetic - geometric > 1e-12) {
    const difference = (arithmetic - geometric) / 2;

    [arithmetic, geometric] = [
      (arithmetic + geometric) / 2,
      Math.sqrt(arithmetic * geometric),
    ];
    power *= 2;
    sum += power * difference * difference;
  }

  return (Math.PI / (2 * arithmetic)) * (1 - sum);
};

/**
 * The lift slope faster than sound, from linear theory.
 * @param wing The surface
 * @param mach The Mach number, over one
 * @returns dC_N/dα, per radian
 * @internal
 */
export const supersonicSlope = (wing: VaporAirframe, mach: number): number => {
  const beta = Math.sqrt(Math.max(mach * mach - 1, 1e-6));
  const { aspectRatio, taper } = planform(wing);
  const cot =
    1 / Math.max(Math.tan(Math.abs(wing.leadingEdgeSweepRadians)), 1e-3);
  const edge = beta * cot;

  // A tip that is not a point loses half the lift inside its Mach cone, and
  // the more so the squarer it is
  const tip = Math.max(1 - taper / (2 * beta * aspectRatio), 0.5);

  const slope = edge < 1 ? (2 * Math.PI * cot) / ellipticE(edge) : 4 / beta;

  // Never more than a slender wing's of its aspect ratio
  return Math.min(slope * tip, (Math.PI / 2) * aspectRatio);
};

/**
 * A surface's tables: its attached lift, its vortices' and its suction, each
 * as the coefficient of its own law in the angle of attack.
 * @param wing The surface
 * @returns The tables
 * @internal
 */
export const liftTables = (
  wing: VaporAirframe,
): {
  potential: Float64Array;
  vortex: Float64Array;
  suction: Float64Array;
} => {
  const potential = new Float64Array(MACH_STEPS);
  const vortex = new Float64Array(MACH_STEPS);
  const suction = new Float64Array(MACH_STEPS);

  const { aspectRatio } = planform(wing);
  const sharp = Math.min(Math.max(wing.leadingEdgeSharpness, 0), 1);
  const cos = Math.max(Math.cos(wing.leadingEdgeSweepRadians), 0.05);
  const cot =
    1 / Math.max(Math.tan(Math.abs(wing.leadingEdgeSweepRadians)), 1e-3);

  for (let index = 0; index < MACH_STEPS; index++) {
    const mach = index * MACH_STEP;
    const share = supersonicShare(mach);
    const slow = polhamus(wing, Math.min(mach, SUBSONIC));

    let slope = slow.potential;
    let subsonicEdge = 1;

    if (share > 0) {
      const fast = supersonicSlope(wing, Math.max(mach, SUPERSONIC));
      const edge = Math.sqrt(Math.max(mach * mach - 1, 0)) * cot;

      slope += (fast - slope) * share;
      subsonicEdge = Math.sqrt(Math.max(1 - edge * edge, 0));
    }

    // What the edge could carry were the flow to stay on it
    const edgeSuction =
      Math.max(slope - (slope * slope) / (Math.PI * aspectRatio), 0) *
      subsonicEdge;

    potential[index] = slope;

    // Turned up through ninety degrees off a sharp edge, kept by a round one
    vortex[index] = (edgeSuction / cos) * sharp;
    suction[index] = edgeSuction * (1 - sharp);
  }

  return { potential, vortex, suction };
};

// The most a swept section lifts before it stalls, straight on
const SECTION_MAX_LIFT = 1.35;

/**
 * Where a surface stalls and where its vortices burst.
 *
 * A wing with attached flow stalls when its sections do. A sharp, well-swept
 * one is held up by its vortices until they have burst to the apex.
 * @param wing The surface
 * @returns The angles, radians, and how far its edge parts the flow, 0 to 1
 * @internal
 */
export const stallAngles = (
  wing: VaporAirframe,
): { stall: number; burst: number; apex: number; parted: number } => {
  const { trailingEdge: burst, apex } = breakdownAngles(
    wing.leadingEdgeSweepRadians,
  );

  const attached =
    (SECTION_MAX_LIFT * Math.cos(sweepAt(wing, 0.25))) / liftSlope(wing, 0.2);

  const sweepDegrees = (wing.leadingEdgeSweepRadians * 180) / Math.PI;
  // Half sharp is enough for the flow to roll up all along the edge
  const parted = Math.min(2 * wing.leadingEdgeSharpness, 1);
  const held = parted * smoothstep(40, 55, sweepDegrees);

  const stall = Math.max(attached, attached + (apex - attached) * held);

  return { stall: Math.min(stall, 0.7), burst, apex, parted };
};

// A supersonic fighter's volume is this much worse laid out than the ideal
// body's (Raymer, Aircraft Design: 1.8 to 2.2)
/** @internal */
export const WAVE_DRAG_EFFICIENCY = 2;

/**
 * The parasite drag area by Mach number: friction over everything the air
 * wets, and past the drag rise the waves its volume makes.
 *
 * The friction is Raymer's equivalent coefficient, thinned by the heat of a
 * fast boundary layer. The waves are the Sears-Haack body's of the same
 * length and cross-section, 9π/2 (A/l)², times how much worse a real one is
 * laid out, easing past Mach 1.2 as Raymer has it.
 * @param shape What the drag comes from
 * @returns The table, m²
 * @internal
 */
export const dragTable = (shape: {
  wettedAreaSquareMeters: number;
  skinFriction: number;
  crossSectionSquareMeters: number;
  lengthMeters: number;
  waveDragEfficiency: number;
  wing: VaporAirframe;
}): Float64Array => {
  const table = new Float64Array(MACH_STEPS);
  const { wing } = shape;

  const sweep = Math.abs(sweepAt(wing, 0.25));
  const cos = Math.max(Math.cos(sweep), 0.3);

  // Korn's drag divergence for the wing, and no later than a body's own
  const divergence = Math.min(0.87 / cos - wing.thickness / (cos * cos), 0.97);
  const critical = divergence - 0.08;

  const sweepDegrees = (Math.abs(wing.leadingEdgeSweepRadians) * 180) / Math.PI;
  const ideal =
    ((9 * Math.PI) / 2) *
    (shape.crossSectionSquareMeters / Math.max(shape.lengthMeters, 1e-3)) ** 2;

  for (let index = 0; index < MACH_STEPS; index++) {
    const mach = index * MACH_STEP;

    const friction = shape.skinFriction * (1 + 0.144 * mach * mach) ** -0.65;

    const eased =
      1 -
      0.386 *
        Math.max(mach - 1.2, 0) ** 0.57 *
        (1 - (Math.PI * sweepDegrees ** 0.77) / 100);

    table[index] =
      friction * shape.wettedAreaSquareMeters +
      ideal *
        shape.waveDragEfficiency *
        Math.max(eased, 0.2) *
        smoothstep(critical, 1.1, mach);
  }

  return table;
};
