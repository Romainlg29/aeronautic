import { describe, expect, it } from "vitest";
import {
  radarDetectionRangeMeters,
  radarFlickerSquareMeters,
  readRadarCrossSection,
} from "../src/index";

const HEADER_BYTES = 16;
const NAMES_BYTES = 16 + 2 * 24;

type Written = {
  side?: number;
  squares?: number;
  entry?: (at: number) => number;
};

/**
 * A file laid out as `radar-capture` writes it, of one band and two states.
 * @param written What it holds
 * @returns The file
 */
const radarFile = ({
  side = 5,
  squares = 2,
  entry = (at) => (at * 37) % 256,
}: Written = {}): Uint8Array => {
  const entriesAt = HEADER_BYTES + NAMES_BYTES;
  const file = new Uint8Array(entriesAt + 2 * squares * side * side * 2);
  const view = new DataView(file.buffer);
  const write = (text: string, at: number) =>
    file.set(new TextEncoder().encode(text), at);

  write("ARCS", 0);
  view.setUint32(4, 1, true);
  view.setUint16(8, side, true);
  file.set([squares, 1, 2], 10);
  write("X", 16);
  view.setFloat32(24, 8, true);
  view.setFloat32(28, 12, true);
  write("clean", 32);
  write("bay open", 56);

  for (let at = entriesAt; at < file.length; at++) {
    file[at] = entry(at - entriesAt);
  }

  return file;
};

const bitsOf = (...numbers: number[]) => [
  ...new Uint32Array(new Float32Array(numbers).buffer),
];

describe("readRadarCrossSection", () => {
  it("reads the names and the bands", () => {
    const jet = readRadarCrossSection(radarFile());

    expect(jet.bands).toEqual([
      { name: "X", leastGigahertz: 8, greatestGigahertz: 12 },
    ]);
    expect(jet.states).toEqual(["clean", "bay open"]);
    expect([jet.side, jet.isSymmetric]).toEqual([5, false]);
    expect([jet.band("X"), jet.state("bay open")]).toEqual([0, 1]);
  });

  // The Rust reader has the same file and numbers in its tests:
  // crates/radar-cross-section/tests/file.rs
  it.each([
    [0, [0, 0, -1], [897_988_541, 1_058_275_328]],
    [0, [-3, 0.7, -5], [1_154_879_611, 1_077_702_947]],
    [0, [0.3, -0.2, 0.9], [1_202_774_713, 1_065_596_636]],
    [1, [0.1, 0.8, -0.6], [1_210_982_143, 1_073_796_292]],
  ])("gives the bits Rust does in state %i toward %j", (state, at, bits) => {
    const [x, y, z] = at;
    const look = readRadarCrossSection(radarFile()).look(state, 0, { x, y, z });

    expect(bitsOf(look.squareMeters, look.fluctuation)).toEqual(bits);
  });
});

describe("a lookup", () => {
  it("tells left from right only when they differ", () => {
    const left = { x: -1, y: 0, z: 0 };
    const right = { x: 1, y: 0, z: 0 };
    // 0 dBsm in the first square of 50 bytes, and 20 dBsm in the second
    const entry = (at: number) => (at % 100 < 50 ? 120 : 160);
    const jet = readRadarCrossSection(radarFile({ entry }));
    const symmetric = readRadarCrossSection(radarFile({ squares: 1 }));

    expect(jet.look(0, 0, left).squareMeters).toBeCloseTo(1);
    expect(jet.look(0, 0, right).squareMeters).toBeCloseTo(100);
    expect(symmetric.look(0, 0, left)).toEqual(symmetric.look(0, 0, right));
  });

  it("writes to the target it is given", () => {
    const target = { squareMeters: -1, fluctuation: -1 };
    const jet = readRadarCrossSection(radarFile());
    const toward = { x: 1, y: 2, z: 3 };

    expect(jet.look(0, 0, toward, target)).toBe(target);
    expect(target).toEqual(jet.look(0, 0, toward));
  });

  it("reads a file from the middle of a buffer", () => {
    const file = radarFile();
    const buffer = new Uint8Array(file.length + 7);

    buffer.set(file, 3);

    const jet = readRadarCrossSection(buffer.subarray(3, 3 + file.length));
    const whole = readRadarCrossSection(file.buffer as ArrayBuffer);
    const toward = { x: 1, y: 2, z: 3 };

    expect(jet.look(1, 0, toward)).toEqual(whole.look(1, 0, toward));
  });

  it("refuses what is no whole file", () => {
    const file = radarFile();
    const newer = radarFile();

    newer[4] = 9;

    expect(() => readRadarCrossSection(new ArrayBuffer(3))).toThrow("not a");
    expect(() => readRadarCrossSection(newer)).toThrow("version 9");
    expect(() => readRadarCrossSection(file.subarray(0, -1))).toThrow(
      "damaged",
    );
    expect(() => readRadarCrossSection(radarFile({ side: 1 }))).toThrow(
      "damaged",
    );
  });

  it("says what it has when asked for another", () => {
    const jet = readRadarCrossSection(radarFile());

    expect(() => jet.band("Ku")).toThrow('no band "Ku", only X');
    expect(() => jet.state("gear")).toThrow("only clean, bay open");
    expect(() => jet.look(2, 0, { x: 1, y: 0, z: 0 })).toThrow(RangeError);
  });
});

describe("a radar look", () => {
  it("is found at twice the range when sixteen times the size", () => {
    const look = { squareMeters: 16, fluctuation: 1 };

    expect(radarDetectionRangeMeters(look, 20_000, 1)).toBe(40_000);
  });

  it("flickers about its mean, by its fluctuation", () => {
    const steady = { squareMeters: 2, fluctuation: 0 };
    const look = { squareMeters: 2, fluctuation: 1 };
    const [low, middle, high] = [-1, 0, 1].map((normal) =>
      radarFlickerSquareMeters(look, normal),
    );

    expect(radarFlickerSquareMeters(steady, 3)).toBe(2);
    expect(radarFlickerSquareMeters(look, -9)).toBe(0);
    expect(low).toBeLessThan(middle);
    expect(high).toBeGreaterThan(2);
  });
});
