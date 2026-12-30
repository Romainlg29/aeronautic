import { describe, expect, it } from "vitest";
import {
  isVisible,
  readVisualSignature,
  visualContrast,
  visualDetectionRangeMeters,
  visualLight,
  type VisualLook,
  visualSearchRate,
} from "../src/index";

const ENTRIES_AT = 16 + 16 + 2 * 24;
const UP = { x: 0, y: 1, z: 0 };
const EYE = { visibilityMeters: 30_000 };

/** A file laid out as `visual-capture` writes it, of two states. */
const visualFile = (squares = 2): Uint8Array<ArrayBuffer> => {
  const side = 5;
  const file = new Uint8Array(ENTRIES_AT + 2 * squares * side * side * 10);
  const view = new DataView(file.buffer);
  const write = (text: string, at: number) =>
    file.set(new TextEncoder().encode(text), at);

  write("AVIS", 0);
  view.setUint32(4, 1, true);
  view.setUint16(8, side, true);
  file.set([squares, 1, 2], 10);
  write("VISIBLE", 16);
  view.setFloat32(24, 0.38, true);
  view.setFloat32(28, 0.78, true);
  write("clean", 32);
  write("gear down", 56);

  for (let at = ENTRIES_AT; at < file.length; at++) {
    file[at] = ((at - ENTRIES_AT) * 37) % 256;
  }

  return file;
};

const bitsOf = (...numbers: number[]) => [
  ...new BigUint64Array(new Float64Array(numbers).buffer),
];

const black = (squareMeters: number): VisualLook => ({
  squareMeters,
  candelas: -5000 * squareMeters,
  backgroundNits: 5000,
});

describe("readVisualSignature", () => {
  it("reads the names", () => {
    const jet = readVisualSignature(visualFile());

    expect(jet.states).toEqual(["clean", "gear down"]);
    expect(() => jet.state("bay open")).toThrow('no state "bay open"');
  });

  it("refuses what is no whole file", () => {
    expect(() => readVisualSignature(new ArrayBuffer(3))).toThrow("not a");
    expect(() => readVisualSignature(visualFile().subarray(0, -1))).toThrow(
      "visual-capture",
    );
  });
});

// The Rust reader has the same file and numbers in its tests:
// crates/visual-signature/tests/file.rs
const FROM_RUST: [number, number[], number, number, bigint[]][] = [
  [
    0,
    [0, 0, -1],
    100_000,
    5_000,
    [
      0n,
      4_643_575_012_790_619_081n,
      4_654_970_824_127_142_665n,
      4_514_833_496_469_057_170n,
    ],
  ],
  [
    0,
    [-3, 0.7, -5],
    0,
    2_000,
    [
      4_624_484_260_278_819_909n,
      4_691_140_829_006_447_967n,
      4_673_170_496_395_892_940n,
      4_577_206_199_635_658_447n,
    ],
  ],
  [
    1,
    [0.3, -0.2, 0.9],
    90_000,
    7_000,
    [
      4_619_535_981_642_572_648n,
      4_695_403_099_246_869_837n,
      4_672_492_327_820_781_575n,
      4_572_378_118_945_834_442n,
    ],
  ],
  [
    1,
    [0.1, 0.8, -0.6],
    0.2,
    0.001,
    [
      4_633_440_628_223_366_302n,
      4_690_824_961_664_037_668n,
      4_680_408_094_794_591_544n,
      4_586_176_307_421_702_705n,
    ],
  ],
];

describe("a visual lookup", () => {
  it.each(FROM_RUST)(
    "gives the bits Rust does in state %i toward %j",
    (...[state, [x, y, z], sunLux, backgroundNits, bits]) => {
      const jet = readVisualSignature(visualFile());
      const light = visualLight({
        toSun: { x: 0.3, y: 0.8, z: -0.4 },
        up: { x: 0.1, y: 0.9, z: 0.2 },
        sunLux,
        backgroundNits,
      });
      const look = jet.look({ state, light }, { x, y, z });

      expect(
        bitsOf(
          look.squareMeters,
          look.candelas,
          visualDetectionRangeMeters(look, EYE),
          visualSearchRate(look, EYE, 4000),
        ),
      ).toEqual(bits);
    },
  );
});

it("is in the sun on one side only, with one side in the file", () => {
  const jet = readVisualSignature(visualFile(1));
  const lookFrom = (x: number, sunX: number) => {
    const light = visualLight({ toSun: { x: sunX, y: 1, z: 1 }, up: UP });

    return jet.look({ state: 0, light }, { x, y: 0.2, z: 0.3 });
  };

  expect(lookFrom(1, 1)).toEqual(lookFrom(-1, -1));
  expect(lookFrom(1, 1).candelas).not.toBeCloseTo(lookFrom(-1, 1).candelas);
});

describe("a visual target", () => {
  it("writes to the targets it is given", () => {
    const jet = readVisualSignature(visualFile());
    const light = visualLight({ toSun: UP, up: UP });
    const target = jet.look({ state: 0, light }, { x: 1, y: 0, z: 0 });

    expect(jet.look({ state: 0, light }, UP, target)).toBe(target);
    expect(target).toEqual(jet.look({ state: 0, light }, UP));
    expect(visualLight({ toSun: UP, up: UP, sunLux: 0 }, light)).toBe(light);
    expect(light).toEqual(visualLight({ toSun: UP, up: UP, sunLux: 0 }));
  });
});

describe("the eye", () => {
  it("sees an aircraft up to its range, and no farther", () => {
    for (const look of [black(8), black(90), { ...black(20), candelas: 1e6 }]) {
      const range = visualDetectionRangeMeters(look, EYE);

      expect(isVisible(look, EYE, range * 0.999)).toBe(true);
      expect(isVisible(look, EYE, range * 1.001)).toBe(false);
    }
  });

  it("sees less far what blends in, and what is in haze", () => {
    const matched = { ...black(40), candelas: 0 };
    const range = visualDetectionRangeMeters(black(40), EYE);

    expect(visualContrast(black(40))).toBe(-1);
    expect(visualDetectionRangeMeters(matched, EYE)).toBeLessThan(range / 3);
    expect(
      visualDetectionRangeMeters(black(40), { visibilityMeters: 4000 }),
    ).toBeLessThanOrEqual(4000);
  });

  it("finds one sooner when told where to look", () => {
    const told = { ...EYE, searchPerSteradianSecond: 140_000 };

    expect(visualSearchRate(black(40), told, 5000)).toBeCloseTo(
      (visualSearchRate(black(40), EYE, 5000) * 140) / 17,
    );
  });
});
