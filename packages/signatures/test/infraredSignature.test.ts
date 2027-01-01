import { Flight } from "@aeronautic/core";
import { describe, expect, it } from "vitest";
import {
  infraredDetectionRangeMeters,
  infraredHeat,
  type InfraredLook,
  readInfraredSignature,
} from "../src/index";

const ENTRIES_AT = 16 + 16 + 2 * 24 + 513 * 4;
const BEHIND = { x: 0, y: 0, z: 1 };

/**
 * A file laid out as `infrared-capture` writes it, of one band and two states.
 * @param entry Each byte of its entries: skin, engine, dry and reheat plume
 * @returns The file
 */
const infraredFile = (
  entry = (at: number) => (at * 37) % 256,
): Uint8Array<ArrayBuffer> => {
  const side = 5;
  const file = new Uint8Array(ENTRIES_AT + 2 * 2 * side * side * 4);
  const view = new DataView(file.buffer);
  const write = (text: string, at: number) =>
    file.set(new TextEncoder().encode(text), at);

  write("AIRS", 0);
  view.setUint32(4, 1, true);
  view.setUint16(8, side, true);
  file.set([2, 1, 2], 10);
  write("MWIR", 16);
  view.setFloat32(24, 3, true);
  view.setFloat32(28, 5, true);
  write("clean", 32);
  write("bay open", 56);

  for (let at = 0; at < 513; at++) {
    const square = Math.fround(at * at);

    view.setFloat32(80 + at * 4, square * Math.fround(0.37), true);
  }
  for (let at = ENTRIES_AT; at < file.length; at++) {
    file[at] = entry(at - ENTRIES_AT);
  }

  return file;
};

/** 5 km up, at one Mach number and throttle. */
const flying = (mach: number, throttle: number) => ({
  mach,
  throttle,
  temperatureKelvin: 255.7,
  pressureRatio: 0.533,
});

const bitsOf = (look: InfraredLook) => [
  ...new Uint32Array(
    new Float32Array([
      look.wattsPerSteradian,
      look.skinWattsPerSteradian,
      look.engineWattsPerSteradian,
      look.plumeWattsPerSteradian,
    ]).buffer,
  ),
];

describe("readInfraredSignature", () => {
  it("reads the names and the bands", () => {
    const jet = readInfraredSignature(infraredFile());

    expect(jet.bands).toEqual([
      { name: "MWIR", leastMicrometers: 3, greatestMicrometers: 5 },
    ]);
    expect([jet.band("MWIR"), jet.state("bay open")]).toEqual([0, 1]);
    expect(() => jet.band("LWIR")).toThrow('no band "LWIR", only MWIR');
  });

  // The Rust reader has the same file and numbers in its tests:
  // crates/infrared-signature/tests/file.rs
  it.each([
    [
      0,
      [0, 0, -1],
      flying(0.9, 1),
      [1_124_773_072, 0, 1_102_488_076, 1_122_480_413],
    ],
    [
      0,
      [-3, 0.7, -5],
      flying(1.4, 1.05),
      [1_237_090_598, 1_143_095_958, 1_195_763_945, 1_236_680_086],
    ],
    [
      0,
      [0.3, -0.2, 0.9],
      flying(0, 0.3),
      [1_220_083_016, 0, 1_220_082_884, 1_082_421_284],
    ],
    [
      1,
      [0.1, 0.8, -0.6],
      flying(2, 1.1),
      [1_251_872_427, 1_195_539_634, 1_189_693_394, 1_251_713_130],
    ],
  ])(
    "gives the bits Rust does in state %i toward %j",
    (state, at, air, bits) => {
      const [x, y, z] = at;
      const jet = readInfraredSignature(infraredFile());
      const source = { state, band: 0, heat: infraredHeat(air) };

      expect(bitsOf(jet.look(source, { x, y, z }))).toEqual(bits);
    },
  );
});

describe("a file", () => {
  it("reads a file from the middle of a buffer", () => {
    const file = infraredFile();
    const buffer = new Uint8Array(file.length + 7);

    buffer.set(file, 3);

    const jet = readInfraredSignature(buffer.subarray(3, 3 + file.length));
    const source = { state: 1, band: 0, heat: infraredHeat(flying(0.9, 1)) };

    expect(jet.look(source, BEHIND)).toEqual(
      readInfraredSignature(file.buffer).look(source, BEHIND),
    );
  });

  it("refuses what is no whole file", () => {
    expect(() => readInfraredSignature(new ArrayBuffer(3))).toThrow("not an");
    expect(() => readInfraredSignature(infraredFile().subarray(0, -1))).toThrow(
      "infrared-capture",
    );
  });
});

describe("a lookup", () => {
  it("writes to the target it is given", () => {
    const jet = readInfraredSignature(infraredFile());
    const source = { state: 0, band: 0, heat: infraredHeat(flying(0.9, 1)) };
    const target = jet.look(source, { x: 1, y: 0, z: 0 });

    expect(jet.look(source, BEHIND, target)).toBe(target);
    expect(target).toEqual(jet.look(source, BEHIND));
  });

  it("sees no skin that is no hotter than what is behind it", () => {
    // Skin alone
    const file = infraredFile((at) => (at % 4 === 0 ? 180 : 0));
    const jet = readInfraredSignature(file);
    const heat = infraredHeat(flying(0, 1));
    const source = { state: 0, band: 0, heat };

    expect(jet.look(source, BEHIND).wattsPerSteradian).toBe(0);
    heat.backgroundKelvin = 0;
    expect(jet.look(source, BEHIND).wattsPerSteradian).toBeGreaterThan(0);
  });
});

describe("infraredHeat", () => {
  it("follows a flight", () => {
    const flight = new Flight({ airspeedMetersPerSecond: 340, throttle: 1.1 });
    const heat = infraredHeat(flight.values, { exitTemperatureKelvin: 1700 });

    expect(heat.skinKelvin).toBeCloseTo(288.15 * 1.178, 0);
    expect(heat).toMatchObject({ exhaustKelvin: 1700, reheat: 1 });
    expect(heat.pressureRatio).toBeCloseTo(1);
  });

  it("cools the exhaust to idle, and lights the burner past the detent", () => {
    const kelvinAt = (throttle: number) =>
      infraredHeat(flying(0, throttle)).exhaustKelvin;

    expect(kelvinAt(0)).toBeCloseTo(255.7 + 0.4 * (750 - 255.7));
    expect(kelvinAt(1)).toBe(750);
    expect(kelvinAt(1.05)).toBeGreaterThan(1000);
  });
});

it("finds a source four times as bright at twice the range", () => {
  expect(infraredDetectionRangeMeters(400, 5_000, 100)).toBe(10_000);
});
