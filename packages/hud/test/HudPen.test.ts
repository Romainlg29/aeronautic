import { describe, expect, it } from "vitest";
import { GLYPHS } from "../src/glyphs";
import { HudPen, MAX_STROKES } from "../src/HudPen";

const strokesOf = (write: (pen: HudPen) => void) => {
  const pen = new HudPen();

  write(pen);

  return [...pen._strokes.subarray(0, pen.count * 4)];
};

/** A number and a text are the same strokes. */
const expectWritten = (
  value: number,
  format: Parameters<HudPen["number"]>[3],
  text: string,
) => {
  expect(strokesOf((pen) => pen.number(value, 0, 0, format))).toEqual(
    strokesOf((pen) => pen.text(text, 0, 0, format?.align)),
  );
};

describe("HudPen", () => {
  it.each([
    [0, {}, "0"],
    [12_500, {}, "12500"],
    [5, { digits: 3 }, "005"],
    [0.756, { decimals: 2 }, "0.76"],
    [-2.04, { decimals: 1, align: "right" }, "-2.0"],
    [-0.04, { decimals: 1 }, "0.0"],
    [9.96, { decimals: 1, align: "left" }, "10.0"],
  ] as const)("writes %s as %s makes it: %s", (value, format, text) => {
    expectWritten(value, format, text);
  });

  it("writes nothing for a number that is not one", () => {
    expect(strokesOf((pen) => pen.number(Number.NaN, 0, 0))).toEqual([]);
  });

  it("keeps a text on the side it is told", () => {
    const right = strokesOf((pen) => pen.text("H", 0, 0, "right"));
    const left = strokesOf((pen) => pen.text("H", 0, 0, "left"));

    expect(Math.max(right[0], right[2])).toBeLessThanOrEqual(1e-6);
    expect(Math.min(left[0], left[2])).toBeGreaterThanOrEqual(0);
  });

  it("turns what it writes about where it was placed", () => {
    const [fromX, fromY, toX, toY] = strokesOf((pen) => {
      pen.place(1, 2, Math.PI / 2);
      pen.line(0, 0, 1, 0);
    });

    expect([fromX, fromY]).toEqual([1, 2]);
    expect(toX).toBeCloseTo(1);
    expect(toY).toBeCloseTo(3);
  });

  it("stops when it is full, rather than write past the end", () => {
    const pen = new HudPen();

    for (let index = 0; index < MAX_STROKES + 5; index++) pen.line(0, 0, 1, 0);

    expect(pen.count).toBe(MAX_STROKES);
  });

  it("keeps every character inside its cell", () => {
    for (const glyph of GLYPHS) {
      if (!glyph) continue;

      for (let at = 0; at < glyph.length; at += 2) {
        expect(glyph[at]).toBeGreaterThanOrEqual(0);
        expect(glyph[at]).toBeLessThanOrEqual(14 / 24 + 1e-6);
        expect(Math.abs(glyph[at + 1])).toBeLessThanOrEqual(0.5);
      }
    }
  });
});
