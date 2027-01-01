import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { capturedLift, readFlightData } from "../src/index";

const read = (name: string) =>
  readFlightData(readFileSync(new URL(`fixtures/${name}`, import.meta.url)));

const data = read("fighter.flight");
const older = read("fighter-version-2.flight");
const lift = capturedLift(data);
const spread = lift.spread!;
const entries = spread.edgesMeters.length;

/** One Mach number's strips, then the rest of that side */
const at = (kind: keyof typeof spread.strips, mach: number) => [
  ...spread.strips[kind].slice(mach * entries, (mach + 1) * entries),
];
const sum = (values: number[]) =>
  values.reduce((total, value) => total + value, 0);
const machs = Array.from(lift.machs, (_unused, mach) => mach);

describe("where a captured aircraft's lift is", () => {
  it("adds up to what it lifts, at every speed and angle", () => {
    const angles = lift.anglesOfAttackRadians.length;

    for (const mach of machs) {
      const alpha = 2 * sum(at("alpha", mach));
      const flaps = 2 * sum(at("leadingEdge", mach));

      for (let angle = 0; angle < angles; angle++) {
        const entry = mach * angles + angle;

        expect(
          alpha * spread.attached[entry] +
            flaps * spread.leadingEdge[angle] +
            spread.vortexSquareMeters[entry],
        ).toBeCloseTo(lift.liftSquareMeters[entry], 2);
      }
    }
  });

  it("shares out all of the vortices' lift", () => {
    for (const mach of machs) {
      expect(2 * sum(at("vortex", mach))).toBeCloseTo(1, 2);
    }
  });

  it("goes where the controls put it", () => {
    // Stick right: the right wing's trailing edge goes up
    expect(sum(at("roll", 0))).toBeLessThan(0);

    // Stick aft on a tailless wing: its elevons push it down
    expect(sum(at("pull", 0))).toBeLessThan(0);

    // Rolling right wing up unloads that wing, its tip the most
    const rate = at("rollRate", 0).slice(0, -1);

    expect(sum(rate)).toBeLessThan(0);
    expect(rate[2]).toBeGreaterThan(rate[20]);
  });

  it("is not told by a file of version 2, which flies the same", () => {
    const { liftSpread: newer, boom, airflow, ...rest } = data;
    const {
      liftSpread: none,
      boom: silent,
      airflow: unheard,
      ...before
    } = older;

    expect(newer).not.toBeNull();
    expect(none).toBeNull();
    expect(boom).not.toBeNull();
    expect(silent).toBeNull();
    expect(airflow).not.toBeNull();
    expect(unheard).toBeNull();
    expect(capturedLift(older).spread).toBeNull();
    expect(before).toEqual(rest);
  });
});
