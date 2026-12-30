import { captureViews } from "@aeronautic/core";
import { Group, Mesh } from "three";
import { describe, expect, it } from "vitest";
import { measureAirframe } from "../src/measure";
import { shapeStation } from "../src/wingShape";
import { planformWing, roundBody } from "./shapes";

/**
 * A straight wing and a body, and one more surface at some height.
 * @param second Its semispan and edges
 * @param height How far over the wing
 * @returns What is measured
 */
const withSurfaceOver = (
  second: [number, (span: number) => number, (span: number) => number],
  height: number,
) => {
  const over = new Mesh(planformWing(...second));

  over.position.y = height;

  const model = new Group().add(
    new Mesh(
      planformWing(
        6,
        (span) => -1 + span * 0.1,
        (span) => 2 - span * 0.15,
      ),
    ),
    over,
    roundBody(-6, 13, 0.7),
  );

  return measureAirframe(
    captureViews(model, { forward: [-1, 0, 0], resolution: 256 }),
  );
};

describe("measureAirframe, a surface over the wing or under it", () => {
  it.each([
    ["canard", 1.1, -2.5, -0.4],
    ["tail", -1.1, 1, 2.8],
  ] as const)("tells a %s from the wing", (kind, height, leading, trailing) => {
    const { shape, airframe } = withSurfaceOver(
      [2.5, () => leading, () => trailing],
      height,
    );
    const at = shapeStation(shape, 1.6);

    expect(shape.secondary?.kind).toBe(kind);
    expect(shape.secondary?.semispanMeters).toBeCloseTo(2.5, 0);
    expect(shape.secondary?.tipLeadingMeters).toBeCloseTo(leading, 0);
    expect(shape.secondary?.tipHeightMeters).toBeCloseTo(height, 1);

    // And the wing is as it is without it
    expect(Math.abs(at.leadingMeters + 0.84)).toBeLessThan(0.15);
    expect(Math.abs(at.chordMeters - 2.6)).toBeLessThan(0.25);
    expect(Math.abs(at.midMeters)).toBeLessThan(0.05);
    expect(airframe.fuselageRadiusMeters).toBeGreaterThan(0.6);
    expect(airframe.fuselageRadiusMeters).toBeLessThan(0.8);
  });

  it("reads a biplane as two wings", () => {
    const { shape } = withSurfaceOver(
      [6, (span) => -1 + span * 0.1, (span) => 2 - span * 0.15],
      1.8,
    );
    const at = shapeStation(shape, 3);

    // The higher is the wing, and the other lifts as hard as a canard
    expect(at.midMeters).toBeCloseTo(1.8, 1);
    expect(Math.abs(at.chordMeters - 2.25)).toBeLessThan(0.25);
    expect(shape.secondary?.kind).toBe("canard");
    expect(shape.secondary?.semispanMeters).toBeCloseTo(6, 0);
    expect(shape.secondary?.tipHeightMeters).toBeCloseTo(0, 1);
  });
});
