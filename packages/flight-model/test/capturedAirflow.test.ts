import { readFileSync } from "node:fs";
import type { AirflowPart } from "@aeronautic/core";
import { describe, expect, it } from "vitest";
import { readFlightData } from "../src/capture/readFlightData";

const fixture = (name: string) =>
  readFileSync(new URL(`fixtures/${name}`, import.meta.url));

const file = fixture("fighter.flight");

/** The file with 4 bytes of a part written over */
const damage = (part: number, at: number, write: (view: DataView) => void) => {
  const damaged = new Uint8Array(file);
  const start = file.lastIndexOf("FLOW") + 8 + part * 16 + at;

  write(new DataView(damaged.buffer, start, 4));

  return () => readFlightData(damaged);
};

/** Its sizes, in the order it names them */
const numbersOf = (part: AirflowPart) =>
  Object.values(part).filter((value) => typeof value === "number");

describe("what the wind makes noise on, of a captured aircraft", () => {
  const { airflow, additions, gear } = readFlightData(file);
  const parts = airflow!;

  it("has the wing and the fins, always", () => {
    const always = parts.filter((part) => part.with === undefined);

    expect(always.map(({ kind }) => kind)).toEqual(["surface", "surface"]);
    expect(numbersOf(always[0])[2]).toBe(0);
    expect(numbersOf(always[1])[0]).toBeCloseTo(8, 1);
    expect(numbersOf(always[1])[2]).toBeCloseTo((50 * Math.PI) / 180, 1);
  });

  it("has three legs with the gear, and the open bay with its own name", () => {
    const kindsWith = (name: string) =>
      parts.filter((part) => part.with === name).map(({ kind }) => kind);

    expect(gear).not.toBeNull();
    expect(kindsWith("gear").filter((kind) => kind === "leg")).toHaveLength(3);
    expect(kindsWith("bay open")).toEqual(["opening"]);

    for (const { with: name } of parts) {
      if (name === undefined || name === "gear") continue;

      expect(additions.map((addition) => addition.name)).toContain(name);
    }
  });

  it("is as large as the bay", () => {
    // Its doors are 6.15 m long in the model, and 0.45 m wide each
    const bay = parts.find((part) => part.with === "bay open")!;
    const [long, wide, deep] = numbersOf(bay);

    expect(long).toBeCloseTo(6, 1);
    expect(wide).toBeCloseTo(0.9, 1);
    expect(deep).toBeCloseTo(0.8, 1);
  });

  it("is refused when damaged", () => {
    expect(damage(0, 0, (view) => view.setUint16(0, 9, true))).toThrow(
      "damaged",
    );
    expect(damage(0, 2, (view) => view.setUint16(0, 99, true))).toThrow(
      "damaged",
    );
    expect(damage(0, 4, (view) => view.setFloat32(0, 0, true))).toThrow(
      "damaged",
    );
    expect(damage(0, 8, (view) => view.setFloat32(0, NaN, true))).toThrow(
      "damaged",
    );
  });
});
