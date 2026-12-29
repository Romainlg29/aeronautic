import { AIR_GAMMA } from "@aeronautic/core";
import { describe, expect, it } from "vitest";
import {
  defaultVaporAir,
  defaultVaporAirframe,
  defaultVaporFlight,
  defaultVaporLook,
} from "../src";
import { breakdownFraction, vaporDeficit, vaporState } from "../src/physics";
import { shapeStation } from "../src/wingShape";

// What was measured on AGARD-B, a 60 degree delta. Sources: docs/design/wing-vapor.md

const RADIANS_PER_DEGREE = Math.PI / 180;
const SPEED_OF_SOUND = 340.3;

/** Two metres across its body, its span four times that */
const airframe = {
  ...defaultVaporAirframe(),
  spanMeters: 8,
  rootChordMeters: 6.93,
  tipChordMeters: 0.02,
  leadingEdgeSweepRadians: 60 * RADIANS_PER_DEGREE,
  apexMeters: 0,
  wingHeightMeters: 0,
  dihedralRadians: 0,
  thickness: 0.04,
  rootSpanMeters: 1,
};

/** The trailing edge, and the chord where the wing leaves the body */
const TRAILING_EDGE = 6.94;
const EXPOSED_CHORD = 5.2;

const stateAt = (mach: number, degrees: number) =>
  vaporState({
    airframe,
    look: defaultVaporLook(),
    air: {
      ...defaultVaporAir(),
      altitudeMeters: 0,
      temperatureOffsetKelvin: 0,
      relativeHumidity: 0.8,
    },
    flight: {
      ...defaultVaporFlight(),
      airspeedMetersPerSecond: mach * SPEED_OF_SOUND,
      angleOfAttackRadians: degrees * RADIANS_PER_DEGREE,
    },
  });

/** The hardest suction on the wing's skin across one station, and where */
const hardestSuction = (mach: number, degrees: number, ahead: number) => {
  const state = stateAt(mach, degrees);
  const aft = TRAILING_EDGE - ahead * EXPOSED_CHORD;
  const exposed = (1 - ahead) * 3;
  let coefficient = 0;
  let share = 0;

  for (let step = 30; step < 95; step++) {
    const out = 1 + (step / 100) * exposed;
    const { leadingMeters, chordMeters, midMeters, thickness } = shapeStation(
      state.shape,
      out,
    );
    const along = (aft - leadingMeters) / chordMeters;
    const skin =
      midMeters + 2 * thickness * chordMeters * along * (1 - along) + 1e-4;
    const suction =
      (2 * vaporDeficit(state, aft, skin, out)) / (AIR_GAMMA * mach * mach);

    if (suction > coefficient) {
      coefficient = suction;
      share = step / 100;
    }
  }

  return { coefficient, share };
};

describe("the vortices of a wing that a tunnel measured", () => {
  it.each([
    [0.3, 10, 0.69, 1.65],
    [0.3, 10, 0.46, 1.5],
    [0.5, 10, 0.69, 1.5],
    [0.5, 10, 0.46, 1.4],
    [0.8, 10, 0.69, 1.17],
    [0.8, 10, 0.46, 1.2],
    [0.8, 14, 0.46, 1.35],
    [0.95, 14, 0.69, 1.07],
  ])(
    "suck at Mach %f and %f° as hard, %f of the chord ahead of its end",
    (mach, degrees, ahead, measured) => {
      const { coefficient, share } = hardestSuction(mach, degrees, ahead);

      expect(coefficient / measured).toBeGreaterThan(0.7);
      expect(coefficient / measured).toBeLessThan(1.3);

      // Under the core, two thirds of the way out over what the body leaves
      expect(Math.abs(share - 0.68)).toBeLessThan(0.08);
    },
  );

  it("burst as far forward", () => {
    const burstAhead = (degrees: number) =>
      1 - breakdownFraction(airframe, degrees * RADIANS_PER_DEGREE);

    expect(burstAhead(13)).toBe(0);

    for (const [degrees, measured] of [
      [15, 0.41],
      [17, 0.49],
      [20, 0.65],
    ]) {
      expect(Math.abs(burstAhead(degrees) - measured)).toBeLessThan(0.13);
    }
  });
});
