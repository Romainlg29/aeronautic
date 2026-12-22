import {
  breakdown_angles,
  lift_slope,
  planform,
  polhamus,
  sweep_at,
} from "@aeronautic/wing-vapor/physics";
import type { VaporAirframe } from "@aeronautic/wing-vapor";
import { smoothstep, SUBSONIC, SUPERSONIC, supersonic_share } from "./regime";
import { MACH_STEP, MACH_STEPS } from "./types";

// A lifting surface's lift and drag at every Mach number, as tables
//
// Slower than sound it is wing-vapor's own: DATCOM's lift slope and
// Polhamus's suction analogy, so the vapour and the flight agree. Past Mach
// 1.2 it is linear supersonic theory. While the leading edge is swept behind
// its Mach line the flow still knows it is coming, and the slope is the
// slender delta's 2π cot Λ / E, Stewart's (1946); past that the edge is
// supersonic, the slope is Ackeret's 4/β, and there is no suction left to
// recover or to roll into a vortex. Between Mach 0.9 and 1.2 neither theory
// holds, and the tables go smoothly from one to the other

/**
 * The complete elliptic integral of the second kind, from its complementary
 * modulus, by the arithmetic-geometric mean.
 * @param complement √(1 - k²), 0 to 1
 * @returns E(k), 1 to π/2
 */
export const elliptic_e = (complement: number): number => {
  let a = 1;
  let b = Math.min(Math.max(complement, 1e-9), 1);
  let sum = (1 - b * b) / 2;
  let power = 0.5;

  while (a - b > 1e-12) {
    const c = (a - b) / 2;

    [a, b] = [(a + b) / 2, Math.sqrt(a * b)];
    power *= 2;
    sum += power * c * c;
  }

  return (Math.PI / (2 * a)) * (1 - sum);
};

/**
 * The lift slope faster than sound, from linear theory.
 * @param wing The surface
 * @param mach The Mach number, over one
 * @returns dC_N/dα, per radian
 */
export const supersonic_slope = (wing: VaporAirframe, mach: number): number => {
  const beta = Math.sqrt(Math.max(mach * mach - 1, 1e-6));
  const { aspectRatio: aspect_ratio, taper } = planform(wing);
  const cot = 1 / Math.max(Math.tan(Math.abs(wing.leadingEdgeSweepRad)), 1e-3);
  const edge = beta * cot;

  // A tip that is not a point loses half the lift inside its Mach cone, and
  // the more so the squarer it is
  const tip = Math.max(1 - taper / (2 * beta * aspect_ratio), 0.5);

  const slope = edge < 1 ? (2 * Math.PI * cot) / elliptic_e(edge) : 4 / beta;

  // Never more than a slender wing's of its aspect ratio
  return Math.min(slope * tip, (Math.PI / 2) * aspect_ratio);
};

/**
 * A surface's tables: its attached lift, its vortices' and its suction, each
 * as the coefficient of its own law in the angle of attack.
 * @param wing The surface
 * @returns The tables
 */
export const lift_tables = (
  wing: VaporAirframe,
): {
  potential: Float64Array;
  vortex: Float64Array;
  suction: Float64Array;
} => {
  const potential = new Float64Array(MACH_STEPS);
  const vortex = new Float64Array(MACH_STEPS);
  const suction = new Float64Array(MACH_STEPS);

  const { aspectRatio: aspect_ratio } = planform(wing);
  const sharp = Math.min(Math.max(wing.leadingEdgeSharpness, 0), 1);
  const cos = Math.max(Math.cos(wing.leadingEdgeSweepRad), 0.05);
  const cot = 1 / Math.max(Math.tan(Math.abs(wing.leadingEdgeSweepRad)), 1e-3);

  for (let index = 0; index < MACH_STEPS; index++) {
    const mach = index * MACH_STEP;
    const share = supersonic_share(mach);
    const slow = polhamus(wing, Math.min(mach, SUBSONIC));

    let slope = slow.potential;
    let subsonic_edge = 1;

    if (share > 0) {
      const fast = supersonic_slope(wing, Math.max(mach, SUPERSONIC));
      const edge = Math.sqrt(Math.max(mach * mach - 1, 0)) * cot;

      slope += (fast - slope) * share;
      subsonic_edge = Math.sqrt(Math.max(1 - edge * edge, 0));
    }

    // What the edge could carry were the flow to stay on it
    const edge_suction =
      Math.max(slope - (slope * slope) / (Math.PI * aspect_ratio), 0) *
      subsonic_edge;

    potential[index] = slope;

    // Turned up through ninety degrees off a sharp edge, kept by a round one
    vortex[index] = (edge_suction / cos) * sharp;
    suction[index] = edge_suction * (1 - sharp);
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
 * @returns The angles, radians
 */
export const stall_angles = (
  wing: VaporAirframe,
): { stall: number; burst: number; apex: number } => {
  const { trailingEdge: burst, apex } = breakdown_angles(
    wing.leadingEdgeSweepRad,
  );

  const attached =
    (SECTION_MAX_LIFT * Math.cos(sweep_at(wing, 0.25))) / lift_slope(wing, 0.2);

  const sweep_deg = (wing.leadingEdgeSweepRad * 180) / Math.PI;
  const held = wing.leadingEdgeSharpness * smoothstep(40, 55, sweep_deg);

  const stall = Math.max(attached, attached + (apex - attached) * held);

  return { stall: Math.min(stall, 0.7), burst, apex };
};

// A supersonic fighter's volume is this much worse laid out than the ideal
// body's (Raymer, Aircraft Design: 1.8 to 2.2)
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
 */
export const drag_table = (shape: {
  wettedAreaM2: number;
  skinFriction: number;
  crossSectionM2: number;
  lengthM: number;
  waveDragEfficiency: number;
  wing: VaporAirframe;
}): Float64Array => {
  const table = new Float64Array(MACH_STEPS);
  const { wing } = shape;

  const sweep = Math.abs(sweep_at(wing, 0.25));
  const cos = Math.max(Math.cos(sweep), 0.3);

  // Korn's drag divergence for the wing, and no later than a body's own
  const divergence = Math.min(0.87 / cos - wing.thickness / (cos * cos), 0.97);
  const critical = divergence - 0.08;

  const sweep_deg = (Math.abs(wing.leadingEdgeSweepRad) * 180) / Math.PI;
  const ideal =
    ((9 * Math.PI) / 2) *
    (shape.crossSectionM2 / Math.max(shape.lengthM, 1e-3)) ** 2;

  for (let index = 0; index < MACH_STEPS; index++) {
    const mach = index * MACH_STEP;

    const friction =
      shape.skinFriction * Math.pow(1 + 0.144 * mach * mach, -0.65);

    const eased =
      1 -
      0.386 *
        Math.pow(Math.max(mach - 1.2, 0), 0.57) *
        (1 - (Math.PI * Math.pow(sweep_deg, 0.77)) / 100);

    table[index] =
      friction * shape.wettedAreaM2 +
      ideal *
        shape.waveDragEfficiency *
        Math.max(eased, 0.2) *
        smoothstep(critical, 1.1, mach);
  }

  return table;
};
