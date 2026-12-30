import { liftCoefficient, planform, type WingAirframe } from "@aeronautic/core";
import { describe, expect, it } from "vitest";
import {
  dragTable,
  ellipticE,
  liftTables,
  stallAngles,
  supersonicSlope,
} from "../src/aerodynamics";
import { atMach, normalForce } from "../src/step/strips";
import type { LiftingSurface } from "../src/types";

const RADIANS_PER_DEGREE = Math.PI / 180;

/**
 * The docs' fighter's wing, measured by hand: a low aspect ratio delta.
 */
const wing: WingAirframe = {
  spanMeters: 14,
  rootChordMeters: 9.2,
  tipChordMeters: 1.6,
  leadingEdgeSweepRadians: (55 * Math.PI) / 180,
  apexMeters: -5.66,
  wingHeightMeters: 0.08,
  dihedralRadians: (-3 * Math.PI) / 180,
  thickness: 0.06,
  rootSpanMeters: 1.6,
  noseMeters: 9.9,
  fuselageLengthMeters: 18.5,
  fuselageRadiusMeters: 1.4,
  fuselageHeightMeters: 0,
  leadingEdgeSharpness: 0.5,
};

/** A delta: a trapezoid with no tip */
const delta = (sweepDegrees: number) => ({
  ...wing,
  spanMeters: 10,
  rootChordMeters: 5 * Math.tan(sweepDegrees * RADIANS_PER_DEGREE),
  tipChordMeters: 0,
  leadingEdgeSweepRadians: sweepDegrees * RADIANS_PER_DEGREE,
});

describe("ellipticE", () => {
  it("meets the tables", () => {
    // Abramowitz and Stegun: E at k² = 0, 0.5 and 1
    expect(ellipticE(1)).toBeCloseTo(Math.PI / 2, 9);
    expect(ellipticE(Math.SQRT1_2)).toBeCloseTo(1.350643881, 8);
    expect(ellipticE(0)).toBeCloseTo(1, 4);
  });
});

describe("supersonicSlope", () => {
  it("is Ackeret's once the leading edge is supersonic", () => {
    expect(supersonicSlope(delta(45), 2)).toBeCloseTo(4 / Math.sqrt(3), 9);
  });

  it("is the slender wing's as the Mach line leaves the edge far ahead", () => {
    const thin = delta(80);

    expect(supersonicSlope(thin, 1.01)).toBeCloseTo(
      (Math.PI / 2) * planform(thin).aspectRatio,
      1,
    );
  });

  it("joins the two where the edge meets its Mach line", () => {
    // 60° of sweep: tan 60 is β, so at Mach 2
    const below = supersonicSlope(delta(60), 1.999);
    const above = supersonicSlope(delta(60), 2.001);

    expect(below / above).toBeCloseTo(1, 2);
  });
});

describe("liftTables", () => {
  const tables = liftTables(wing);
  const { stall, burst, apex } = stallAngles(wing);
  const surface = {
    stallRadians: stall,
    burstRadians: burst,
    burstApexRadians: apex,
  } as LiftingSurface;

  const slopesAt = (mach: number) => ({
    potential: atMach(tables.potential, mach),
    vortex: atMach(tables.vortex, mach),
  });

  it("lifts as core's wing does below its stall", () => {
    for (const mach of [0.3, 0.6, 0.85]) {
      for (const degrees of [-6, 2, 8, 14, 20]) {
        const alpha = degrees * RADIANS_PER_DEGREE;
        const normal = normalForce(
          surface,
          slopesAt(mach),
          Math.sin(alpha),
          Math.cos(alpha),
        );

        expect(normal * Math.cos(alpha)).toBeCloseTo(
          liftCoefficient(wing, alpha, mach).total,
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
    expect(atMach(tables.vortex, 2.5)).toBe(0);
  });

  it("falls off past the stall and stays a plate's broadside", () => {
    const force = (degrees: number) =>
      normalForce(
        surface,
        slopesAt(0.3),
        Math.sin(degrees * RADIANS_PER_DEGREE),
        Math.cos(degrees * RADIANS_PER_DEGREE),
      );

    // Its lift does, while what pushes square to it holds
    const lift = (degrees: number) =>
      force(degrees) * Math.cos(degrees * RADIANS_PER_DEGREE);

    expect(lift(45)).toBeLessThan(lift(28));
    expect(force(90)).toBeCloseTo(1.17, 2);
  });
});

describe("dragTable", () => {
  const table = dragTable({
    wettedAreaSquareMeters: 213,
    skinFriction: 0.0035,
    crossSectionSquareMeters: 5,
    lengthMeters: 16.8,
    waveDragEfficiency: 2,
    wing,
  });

  it("is friction alone until the drag rise", () => {
    expect(atMach(table, 0)).toBeCloseTo(213 * 0.0035, 6);
    expect(atMach(table, 0.85)).toBeLessThan(atMach(table, 0));
  });

  it("rises through Mach one and eases past it", () => {
    expect(atMach(table, 1.2)).toBeGreaterThan(3 * atMach(table, 0.8));
    expect(atMach(table, 2)).toBeLessThan(atMach(table, 1.2));
  });
});
