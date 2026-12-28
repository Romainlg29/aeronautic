import { readFileSync } from "node:fs";
import { readCapture } from "@aeronautic/core";
import { describe, expect, it } from "vitest";
import { captureAirframe } from "../src/measure";
import { WingVapor } from "../src/WingVapor";
import { fighterFilter, loadFighter } from "./fixtures/fighter";

// The docs' fighter, by the command that docs/design/shape-capture.md gives
const FILE = new URL("fixtures/fighter.shape", import.meta.url);

describe("a shape captured ahead of time", () => {
  it("is the wing the page measures, only finer", async () => {
    const captured = readCapture(readFileSync(FILE));
    const measured = captureAirframe(await loadFighter(), {
      filter: fighterFilter,
      resolution: 512,
    });

    expect(captured.airframe.spanMeters).toBeCloseTo(
      measured.airframe.spanMeters,
      2,
    );
    expect(captured.shape.rootSpanMeters).toBeCloseTo(
      measured.shape.rootSpanMeters,
      1,
    );

    // Outboard of the body: to a few pixels of the coarser of the two
    for (let station = 12; station < 64; station++) {
      for (const row of [
        "leadingMeters",
        "chordMeters",
        "midMeters",
      ] as const) {
        expect(
          Math.abs(captured.shape[row][station] - measured.shape[row][station]),
          `${row} ${station}`,
        ).toBeLessThan(0.1);
      }

      expect(
        Math.abs(
          captured.shape.loading[station] - measured.shape.loading[station],
        ),
      ).toBeLessThan(0.02);
    }
  });

  it("is flown as it is, with nothing measured", () => {
    const capture = readCapture(readFileSync(FILE));
    const vapor = new WingVapor({ capture });

    expect(vapor.shape).toBe(capture.shape);
    expect(vapor.airframe.spanMeters).toBe(capture.airframe.spanMeters);

    vapor.dispose();
  });

  it("knows where the fighter's exhausts are", () => {
    const { engines } = readCapture(readFileSync(FILE));

    expect(engines).toHaveLength(2);

    for (const [across, up, aft] of engines) {
      expect(Math.abs(across)).toBeCloseTo(0.75);
      expect(up).toBeCloseTo(0.05);
      expect(aft).toBeCloseTo(7);
    }
  });
});
