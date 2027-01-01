import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { buildAircraft } from "../src/aircraft";
import { capturedLift } from "../src/capture/capturedLift";
import { readFlightData } from "../src/capture/readFlightData";
import { forces } from "../src/forces";
import { STATE_STRIDE } from "../src/stateLayout";
import { force } from "../src/step/loads";

const data = readFlightData(
  readFileSync(new URL("fixtures/fighter.flight", import.meta.url)),
);
const lift = capturedLift(data);
const angles = lift.anglesOfAttackRadians;

/** The entry of the slowest Mach number nearest an angle */
const entryAt = (radians: number) =>
  angles.reduce(
    (nearest, angle, entry) =>
      Math.abs(angle - radians) < Math.abs(angles[nearest] - radians)
        ? entry
        : nearest,
    0,
  );

describe("capturedLift", () => {
  it("has every angle of every Mach number", () => {
    expect(lift.liftSquareMeters).toHaveLength(
      lift.machs.length * angles.length,
    );
  });

  it("grows as a delta's does", () => {
    const area = 73;
    const slope =
      (lift.liftSquareMeters[entryAt(0.1)] -
        lift.liftSquareMeters[entryAt(0)]) /
      (angles[entryAt(0.1)] - angles[entryAt(0)]) /
      area;

    // Two to three a radian, for an aspect ratio of 2.7
    expect(slope).toBeGreaterThan(2);
    expect(slope).toBeLessThan(3.5);
  });

  it("is what the flight model lifts, hands off", () => {
    const aircraft = buildAircraft(data, { massKilograms: 20_000 });
    const speed = 100;

    for (const radians of [-0.1, 0.05, 0.3]) {
      const entry = entryAt(radians);
      const angle = angles[entry];

      forces(
        aircraft,
        {
          right: 0,
          up: speed * Math.sin(angle),
          aft: speed * Math.cos(angle),
          turnX: 0,
          turnY: 0,
          turnZ: 0,
          densityKilogramsPerCubicMeter: 1,
          pressurePascals: 1e5,
          temperatureKelvin: 288,
          airspeedMetersPerSecond: speed,
          mach: lift.machs[0],
          fast: 0,
          angleOfAttackRadians: angle,
          sideslipRadians: 0,
        },
        new Float64Array(STATE_STRIDE),
        0,
      );

      const lifted = force[1] * Math.cos(angle) - force[2] * Math.sin(angle);

      expect(lifted / (speed ** 2 / 2)).toBeCloseTo(
        lift.liftSquareMeters[entry],
        2,
      );
    }
  });
});
