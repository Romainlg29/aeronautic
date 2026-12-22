import { default_vapor_airframe } from "@aeronautic/wing-vapor";
import { lift_coefficient, planform } from "@aeronautic/wing-vapor/physics";
import { describe, expect, it } from "vitest";
import {
  drag_table,
  elliptic_e,
  lift_tables,
  stall_angles,
  supersonic_slope,
} from "./aerodynamics";
import { at_mach, normal_force } from "./dynamics";
import type { LiftingSurface } from "./types";

const DEG = Math.PI / 180;
const wing = default_vapor_airframe();

/** A delta: a trapezoid with no tip */
const delta = (sweep_deg: number) => ({
  ...wing,
  spanM: 10,
  rootChordM: 5 * Math.tan(sweep_deg * DEG),
  tipChordM: 0,
  leadingEdgeSweepRad: sweep_deg * DEG,
});

describe("elliptic_e", () => {
  it("meets the tables", () => {
    // Abramowitz and Stegun: E at k² = 0, 0.5 and 1
    expect(elliptic_e(1)).toBeCloseTo(Math.PI / 2, 9);
    expect(elliptic_e(Math.SQRT1_2)).toBeCloseTo(1.350643881, 8);
    expect(elliptic_e(0)).toBeCloseTo(1, 4);
  });
});

describe("supersonic_slope", () => {
  it("is Ackeret's once the leading edge is supersonic", () => {
    expect(supersonic_slope(delta(45), 2)).toBeCloseTo(4 / Math.sqrt(3), 9);
  });

  it("is the slender wing's as the Mach line leaves the edge far ahead", () => {
    const thin = delta(80);

    expect(supersonic_slope(thin, 1.01)).toBeCloseTo(
      (Math.PI / 2) * planform(thin).aspectRatio,
      1,
    );
  });

  it("joins the two where the edge meets its Mach line", () => {
    // 60° of sweep: tan 60 is β, so at Mach 2
    const below = supersonic_slope(delta(60), 1.999);
    const above = supersonic_slope(delta(60), 2.001);

    expect(below / above).toBeCloseTo(1, 2);
  });
});

describe("lift_tables", () => {
  const tables = lift_tables(wing);
  const { stall, burst, apex } = stall_angles(wing);
  const surface = {
    stallRad: stall,
    burstRad: burst,
    burstApexRad: apex,
  } as LiftingSurface;

  it("lifts as wing-vapor's wing does below its stall", () => {
    for (const mach of [0.3, 0.6, 0.85]) {
      for (const degrees of [-6, 2, 8, 14, 20]) {
        const alpha = degrees * DEG;
        const normal = normal_force(
          surface,
          at_mach(tables.potential, mach),
          at_mach(tables.vortex, mach),
          Math.sin(alpha),
          Math.cos(alpha),
        );

        expect(normal * Math.cos(alpha)).toBeCloseTo(
          lift_coefficient(wing, alpha, mach).total,
          2,
        );
      }
    }
  });

  it("goes over smoothly from slower than sound to faster", () => {
    for (let index = 1; index < tables.potential.length; index++) {
      const before = tables.potential[index - 1];

      expect(Math.abs(tables.potential[index] - before)).toBeLessThan(
        before * 0.08,
      );
    }
  });

  it("has no vortex left off a supersonic edge", () => {
    expect(at_mach(tables.vortex, 2.5)).toBe(0);
  });

  it("falls off past the stall and stays a plate's broadside", () => {
    const force = (degrees: number) =>
      normal_force(
        surface,
        at_mach(tables.potential, 0.3),
        at_mach(tables.vortex, 0.3),
        Math.sin(degrees * DEG),
        Math.cos(degrees * DEG),
      );

    expect(force(45)).toBeLessThan(force(28));
    expect(force(90)).toBeCloseTo(1.17, 2);
  });
});

describe("drag_table", () => {
  const table = drag_table({
    wettedAreaM2: 213,
    skinFriction: 0.0035,
    crossSectionM2: 5,
    lengthM: 16.8,
    waveDragEfficiency: 2,
    wing,
  });

  it("is friction alone until the drag rise", () => {
    expect(at_mach(table, 0)).toBeCloseTo(213 * 0.0035, 6);
    expect(at_mach(table, 0.85)).toBeLessThan(at_mach(table, 0));
  });

  it("rises through Mach one and eases past it", () => {
    expect(at_mach(table, 1.2)).toBeGreaterThan(3 * at_mach(table, 0.8));
    expect(at_mach(table, 2)).toBeLessThan(at_mach(table, 1.2));
  });
});
