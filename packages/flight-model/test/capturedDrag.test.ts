import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { capturedDrag } from "../src/capture/capturedDrag";
import { capturedLift } from "../src/capture/capturedLift";
import { readFlightData } from "../src/capture/readFlightData";

const data = readFlightData(
  readFileSync(new URL("fixtures/fighter.flight", import.meta.url)),
);
const table = capturedDrag(data);
const angles = table.anglesOfAttackRadians;
const level = angles.indexOf(0);

describe("capturedDrag", () => {
  it("has the lift of capturedLift", () => {
    expect(table.liftSquareMeters).toEqual(capturedLift(data).liftSquareMeters);
  });

  it("drags at every angle and speed, least at none", () => {
    table.machs.forEach((_unused, mach) => {
      const drags = table.dragSquareMeters.slice(
        mach * angles.length,
        (mach + 1) * angles.length,
      );

      expect(Math.min(...drags)).toBeGreaterThan(0);
      expect(drags[level]).toBeLessThan(drags[level + 4]);
    });
  });

  it("has a fighter's lift over drag at its best", () => {
    const slow = table.machs.findIndex((mach) => mach > 0.8);
    const ratios = Array.from(angles, (_unused, angle) => {
      const entry = slow * angles.length + angle;

      return table.liftSquareMeters[entry] / table.dragSquareMeters[entry];
    });

    expect(Math.max(...ratios)).toBeGreaterThan(8);
    expect(Math.max(...ratios)).toBeLessThan(11);
  });
});
