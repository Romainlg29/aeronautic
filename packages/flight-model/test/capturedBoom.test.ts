import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { readFlightData } from "../src/capture/readFlightData";

const fixture = (name: string) =>
  readFileSync(new URL(`fixtures/${name}`, import.meta.url));

const file = fixture("fighter.flight");
const boom = readFlightData(file).boom!;

describe("a captured aircraft's boom", () => {
  it("has a cut for each direction of each Mach number", () => {
    const cuts = boom.machs.length * boom.directionsRadians.length;

    expect([...boom.machs]).toEqual(
      [1.2, 1.6, 2.2, 3].map((mach) => Math.fround(mach)),
    );
    expect(boom.directionsRadians.at(-1)).toBeCloseTo(Math.PI);
    expect(boom.lengthsMeters).toHaveLength(cuts);
    expect(boom.areasSquareMeters).toHaveLength(cuts * 61);
    expect(boom.liftShares).toHaveLength(cuts * 61);
  });

  it("starts from nothing and carries all its lift by the tail", () => {
    for (let cut = 0; cut < boom.lengthsMeters.length; cut++) {
      expect(boom.areasSquareMeters[cut * 61]).toBe(0);
      expect(boom.liftShares[cut * 61]).toBe(0);
      expect(boom.liftShares[cut * 61 + 60]).toBeCloseTo(1, 3);
    }
  });

  it("is as large as the fighter", () => {
    // crates/flight-data/tests/boom.rs has the same
    expect(boom.lengthsMeters[0]).toBeCloseTo(17.1, 1);
    expect(Math.max(...boom.areasSquareMeters.subarray(0, 61))).toBeCloseTo(
      5.0,
      1,
    );
  });

  it("is none in an older file, and refused when damaged", () => {
    const damaged = new Uint8Array(file);
    const at = file.lastIndexOf("BOOM") + 8;

    damaged[at] = 9;

    expect(readFlightData(fixture("fighter-version-1.flight")).boom).toBeNull();
    expect(() => readFlightData(damaged)).toThrow("damaged");
  });
});
