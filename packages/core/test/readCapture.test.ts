import { describe, expect, it } from "vitest";
import { readCapture } from "../src/capture";

const STATIONS = 64;
const HEADER_WORDS = 44;

type Written = { engines?: number[]; secondary?: number; forward?: number[] };

/**
 * A file laid out as `shape-capture` writes it, whose tables count up from
 * 100, 200 and so on.
 * @param written What it holds
 * @returns The file
 */
const capturedFile = ({
  engines = [],
  secondary = 0,
  forward = [0, 0, -1],
}: Written = {}): ArrayBuffer => {
  const length = HEADER_WORDS + 9 * STATIONS + engines.length;
  const file = new ArrayBuffer(length * 4);
  const counts = new Uint32Array(file);
  const floats = new Float32Array(file);

  new Uint8Array(file).set(new TextEncoder().encode("ASHP"));
  counts.set(
    [1, length * 4, 0xdeadbeef, 64, 64, engines.length / 3, secondary],
    1,
  );
  floats.set([0, 0, 0, ...forward, 0, 1, 0, -9, -1, -7, 8, 2, 7], 8);

  for (let dial = 0; dial < 13; dial++) floats[23 + dial] = dial + 1;

  floats.set([2.5, -4, 0.5, 0.25, 5], 36);
  floats[41] = 6;

  for (let entry = 0; entry < 9 * STATIONS; entry++) {
    floats[HEADER_WORDS + entry] =
      100 * (Math.floor(entry / STATIONS) + 1) + (entry % STATIONS);
  }

  floats.set(engines, HEADER_WORDS + 9 * STATIONS);

  return file;
};

describe("readCapture", () => {
  it("reads every table from its place", () => {
    const { airframe, shape, body, source, min, max } =
      readCapture(capturedFile());

    expect(source).toBe(0xdeadbeef);
    expect(min).toEqual([-9, -1, -7]);
    expect(max).toEqual([8, 2, 7]);
    expect(airframe.spanMeters).toBe(1);
    expect(airframe.rootSpanMeters).toBe(9);
    expect(airframe.fuselageHeightMeters).toBe(13);
    expect(shape.semispanMeters).toBe(6);
    expect(shape.rootSpanMeters).toBe(9);
    expect(shape.secondary).toBeNull();

    const firsts = [
      shape.leadingMeters,
      shape.chordMeters,
      shape.midMeters,
      shape.thickness,
      shape.loading,
      body.areaSquareMeters,
      body.halfWidthMeters,
      body.bottomMeters,
      body.topMeters,
    ].map((table) => [table.length, table[0], table[63]]);

    expect(firsts).toEqual(
      Array.from({ length: 9 }, (_unused, table) => [
        64,
        100 * (table + 1),
        100 * (table + 1) + 63,
      ]),
    );
  });

  it("reads the tables in place, from a buffer or a part of one", () => {
    const file = capturedFile();
    const larger = new Uint8Array(file.byteLength + 8);

    larger.set(new Uint8Array(file), 4);

    const part = larger.subarray(4, 4 + file.byteLength);

    expect(readCapture(file).shape.leadingMeters.buffer).toBe(file);
    expect(readCapture(part).shape.leadingMeters.buffer).toBe(larger.buffer);
  });

  it("copies a part that does not start on a multiple of four", () => {
    const file = capturedFile();
    const larger = new Uint8Array(file.byteLength + 1);

    larger.set(new Uint8Array(file), 1);

    expect(readCapture(larger.subarray(1)).shape.chordMeters[1]).toBe(201);
  });
});

describe("what a captured shape says", () => {
  it("tells a canard from a tail", () => {
    expect(readCapture(capturedFile({ secondary: 1 })).shape.secondary).toEqual(
      {
        kind: "canard",
        semispanMeters: 2.5,
        tipLeadingMeters: -4,
        tipChordMeters: 0.5,
        tipHeightMeters: 0.25,
        areaSquareMeters: 5,
      },
    );
    expect(
      readCapture(capturedFile({ secondary: 2 })).shape.secondary?.kind,
    ).toBe("tail");
  });

  it("puts the engines back on the model, whichever way it faces", () => {
    // Seven metres aft of the origin, a little up and out along the left wing
    const engines = [7, 0.5, 2];

    const [ahead] = readCapture(capturedFile({ engines })).engines;
    const [sideways] = readCapture(
      capturedFile({ engines, forward: [1, 0, 0] }),
    ).engines;

    for (const [index, value] of [-2, 0.5, 7].entries()) {
      expect(ahead[index]).toBeCloseTo(value);
    }

    for (const [index, value] of [-7, 0.5, -2].entries()) {
      expect(sideways[index]).toBeCloseTo(value);
    }
  });

  it("refuses what it cannot read, and says what to do", () => {
    const newer = capturedFile();

    new Uint32Array(newer)[1] = 2;

    expect(() => readCapture(new ArrayBuffer(12))).toThrow(/not a captured/);
    expect(() => readCapture(new ArrayBuffer(2504))).toThrow(/not a captured/);
    expect(() => readCapture(newer)).toThrow(/version 2.*Capture the model/);
    expect(() => readCapture(capturedFile().slice(0, 2000))).toThrow(/damaged/);
    expect(() => readCapture(capturedFile({ secondary: 3 }))).toThrow(
      /damaged/,
    );
  });
});
