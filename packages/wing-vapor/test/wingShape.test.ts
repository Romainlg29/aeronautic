import { describe, expect, it } from "vitest";
import { defaultVaporAirframe } from "../src/types";
import {
  latticeLoading,
  SHAPE_STATIONS,
  shapePlanform,
  shapeStation,
  trapezoidShape,
} from "../src/wingShape";

const airframe = defaultVaporAirframe();

describe("trapezoidShape", () => {
  it("is the airframe's planform", () => {
    const shape = trapezoidShape(airframe);
    const tip = shapeStation(shape, airframe.spanMeters / 2);

    expect(shape.leadingMeters[0]).toBeCloseTo(airframe.apexMeters);
    expect(shape.chordMeters[0]).toBeCloseTo(airframe.rootChordMeters);
    expect(tip.chordMeters).toBeCloseTo(airframe.tipChordMeters);

    const planform = shapePlanform(shape);

    expect(planform.areaSquareMeters).toBeCloseTo(
      (airframe.spanMeters *
        (airframe.rootChordMeters + airframe.tipChordMeters)) /
        2,
      1,
    );
    expect(planform.sweepRadians).toBeCloseTo(
      airframe.leadingEdgeSweepRadians,
      3,
    );
  });
});

describe("latticeLoading", () => {
  it("is elliptic on an elliptic wing", () => {
    // Prandtl's result: an elliptic planform, unswept at its quarter chord,
    // carries an elliptic loading
    const shape = trapezoidShape({ ...airframe, spanMeters: 20 });

    for (let station = 0; station < SHAPE_STATIONS; station++) {
      const eta = station / (SHAPE_STATIONS - 1);
      const chord = 2 * Math.sqrt(Math.max(1 - eta * eta, 0));

      shape.chordMeters[station] = Math.max(chord, 1e-3);
      shape.leadingMeters[station] = -chord / 4;
    }

    shape.loading.set(latticeLoading(shape));

    for (const eta of [0, 0.3, 0.6, 0.85]) {
      const elliptic = (4 / Math.PI) * Math.sqrt(1 - eta * eta);

      expect(
        Math.abs(shapeStation(shape, eta * 10).loading - elliptic),
      ).toBeLessThan(0.06);
    }
  });

  it("averages one, and is nothing at the tip", () => {
    const { loading } = trapezoidShape(airframe);

    let mean = 0;

    for (let station = 1; station < SHAPE_STATIONS; station++) {
      mean += (loading[station - 1] + loading[station]) / 2;
    }

    expect(mean / (SHAPE_STATIONS - 1)).toBeCloseTo(1, 3);
    expect(loading[SHAPE_STATIONS - 1]).toBe(0);
  });

  it("loads a swept wing's tips more than a straight one's", () => {
    const straight = {
      ...airframe,
      leadingEdgeSweepRadians: 0,
      tipChordMeters: 9.2,
    };
    const swept = { ...straight, leadingEdgeSweepRadians: 0.8 };

    expect(shapeStation(trapezoidShape(swept), 5.5).loading).toBeGreaterThan(
      shapeStation(trapezoidShape(straight), 5.5).loading,
    );
  });
});
