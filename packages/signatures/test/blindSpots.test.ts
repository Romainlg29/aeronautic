import { describe, expect, it } from "vitest";
import { readBlindSpots } from "../src/index";

const ENTRIES_AT = 16 + 16 + 2 * 24 + 12;

/**
 * A file laid out as `blind-spot-capture` writes it, of one sensor and two
 * states, with 5 entries to a side.
 * @param entry Each byte, of two entries
 * @returns The file
 */
const blindFile = (entry = (at: number) => (at * 37) % 256): Uint8Array => {
  const file = new Uint8Array(ENTRIES_AT + 2 * 5 * 5);
  const view = new DataView(file.buffer);
  const write = (text: string, at: number) =>
    file.set(new TextEncoder().encode(text), at);

  write("ABLD", 0);
  view.setUint32(4, 1, true);
  view.setUint16(8, 5, true);
  file.set([2, 1, 2], 10);
  write("pilot", 16);
  write("clean", 32);
  write("gear down", 56);
  [-3.5, 1, 0.25].forEach((meters, at) =>
    view.setFloat32(80 + at * 4, meters, true),
  );

  for (let at = ENTRIES_AT; at < file.length; at++) {
    file[at] = entry(at - ENTRIES_AT);
  }

  return file;
};

const bitsOf = (number: number) =>
  new Uint32Array(new Float32Array([number]).buffer)[0];

describe("readBlindSpots", () => {
  it("reads the names, and where the pilot is in the aircraft's frame", () => {
    const jet = readBlindSpots(blindFile());

    expect(jet.sensors).toEqual([
      { name: "pilot", placeMeters: { x: -0.25, y: 1, z: -3.5 } },
    ]);
    expect(jet.states).toEqual(["clean", "gear down"]);
    expect([jet.sensor("pilot"), jet.state("gear down")]).toEqual([0, 1]);
  });

  // The Rust reader has the same file and numbers in its tests:
  // crates/blind-spots/tests/file.rs
  it.each([
    [0, [0, 0, -1], 0],
    [0, [-3, 0.7, -5], 1_060_086_646],
    [0, [0.3, -0.2, 0.9], 1_050_413_504],
    [1, [0.1, 0.8, -0.6], 1_055_647_285],
  ])("gives the bits Rust does in state %i toward %j", (state, at, bits) => {
    const [x, y, z] = at;
    const clear = readBlindSpots(blindFile()).clearFraction(state, 0, {
      x,
      y,
      z,
    });

    expect(bitsOf(clear)).toBe(bits);
  });

  it("refuses what is no whole file", () => {
    const file = blindFile();

    expect(() => readBlindSpots(new ArrayBuffer(3))).toThrow("not a file");
    expect(() => readBlindSpots(file.subarray(0, -1))).toThrow("damaged");
  });
});

describe("a sensor", () => {
  it("sees on the side that is clear", () => {
    // The first 25 entries of a state are its left half, two to a byte
    const jet = readBlindSpots(blindFile((at) => (at % 25 < 12 ? 0xff : 0)));

    expect(jet.sees(0, 0, { x: -1, y: 0, z: 0 })).toBe(true);
    expect(jet.sees(0, 0, { x: 1, y: 0, z: 0 })).toBe(false);
  });

  it("says what the file has when asked for another", () => {
    const jet = readBlindSpots(blindFile());

    expect(() => jet.sensor("radar")).toThrow('no sensor "radar", only pilot');
    expect(() => jet.sees(0, 1, { x: 1, y: 0, z: 0 })).toThrow(RangeError);
  });
});
