import { describe, expect, it } from "vitest";
import { readLift, type LiftTable } from "../src/liftTable";
import { WingVapor } from "../src/WingVapor";

const TABLE: LiftTable = {
  machs: [0.2, 0.8],
  anglesOfAttackRadians: [-0.1, 0, 0.2],
  liftSquareMeters: [-10, 0, 20, -20, 0, 40],
};

describe("a captured lift", () => {
  it("is read between its angles and its Mach numbers", () => {
    expect(readLift(TABLE, 0.2, 0.2)).toBe(20);
    expect(readLift(TABLE, 0.1, 0.2)).toBeCloseTo(10, 9);
    expect(readLift(TABLE, 0.1, 0.5)).toBeCloseTo(15, 9);
  });

  it("holds its ends' values past them", () => {
    expect(readLift(TABLE, 1, 3)).toBe(40);
    expect(readLift(TABLE, -1, 0)).toBe(-10);
  });

  it("is what the vapor lifts, until it is taken off", () => {
    const vapor = new WingVapor({
      airspeedMetersPerSecond: 200,
      angleOfAttackRadians: 0.1,
    });
    const estimated = vapor.state.flight.liftNewtons;

    vapor.setLift({ ...TABLE, liftSquareMeters: [-5, 0, 10, -5, 0, 10] });

    const { air, flight } = vapor.state;
    const pressure =
      0.5 *
      air.densityKilogramsPerCubicMeter *
      vapor.state.field.speedMetersPerSecond ** 2;

    expect(flight.liftNewtons / (5 * pressure)).toBeCloseTo(1, 6);

    vapor.setLift(null);
    expect(vapor.state.flight.liftNewtons).toBe(estimated);
    vapor.dispose();
  });
});
