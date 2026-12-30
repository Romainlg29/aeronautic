import { Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { readHitMap } from "../src/index";

const PARTS = ["left wing", "right wing", "engine"];
const STATES = ["clean", "gear down"];
const SIZE = [3, 2, 2];
const BRICKS = 5;
const PLACES = 24;

/** The numbers the Rust test makes its file of, from 0 to 65535. */
const createNumbers = () => {
  let seed = 7;

  return () => {
    seed = (Math.imul(seed, 1_664_525) + 1_013_904_223) >>> 0;

    return seed >>> 16;
  };
};

/** A third or so of the cells of each brick, each with a part. */
const createBricks = (next: () => number) => {
  const words: number[] = [];
  const cells: number[] = [];

  for (let brick = 0; brick < BRICKS; brick++) {
    const bits = [0, 0];
    const first = cells.length;

    for (let bit = 0; bit < 64; bit++) {
      if (next() % 12 !== 0) continue;
      bits[bit >> 5] |= 1 << (bit % 32);
      cells.push(next() % 3);
    }

    words.push(...bits, first);
  }

  return { words, cells };
};

/** The file of crates/hit-map/tests/file.rs. */
const hitMapFile = (): Uint8Array<ArrayBuffer> => {
  const next = createNumbers();
  const { words, cells } = createBricks(next);
  const bricksAt = 44 + 5 * 24;
  const gridsAt = bricksAt + words.length * 4;
  const cellsAt = gridsAt + PLACES * 2;
  const file = new Uint8Array(cellsAt + cells.length);
  const view = new DataView(file.buffer);
  const write = (text: string, at: number) =>
    file.set(new TextEncoder().encode(text), at);

  write("AHIT", 0);
  view.setUint32(4, 1, true);
  view.setUint32(8, file.length, true);
  [0.1, -0.6, -0.4, -0.3].forEach((value, index) =>
    view.setFloat32(12 + index * 4, value, true),
  );
  SIZE.forEach((along, axis) => view.setUint16(28 + axis * 2, along, true));
  file.set([PARTS.length, STATES.length], 34);
  view.setUint32(36, BRICKS, true);
  view.setUint32(40, cells.length, true);
  [...PARTS, ...STATES].forEach((name, index) => write(name, 44 + index * 24));
  words.forEach((word, index) =>
    view.setUint32(bricksAt + index * 4, word, true),
  );
  for (let place = 0; place < PLACES; place++) {
    view.setUint16(gridsAt + place * 2, next() % 6, true);
  }
  file.set(cells, cellsAt);

  return file;
};

describe("readHitMap", () => {
  it("reads the names", () => {
    const jet = readHitMap(hitMapFile());

    expect([jet.parts, jet.states]).toEqual([PARTS, STATES]);
    expect([jet.part("engine"), jet.state("gear down")]).toEqual([2, 1]);
    expect(() => jet.part("tail")).toThrow('no part "tail", only left wing');
    expect(jet.cellMeters).toBeCloseTo(0.1);
  });

  it("reads a file from the middle of a buffer", () => {
    const file = hitMapFile();
    const buffer = new Uint8Array(file.length + 7);

    buffer.set(file, 3);

    const jet = readHitMap(buffer.subarray(3, 3 + file.length));

    expect(jet.burst({ state: 0 }, new Vector3())).toEqual(
      readHitMap(file.buffer).burst({ state: 0 }, new Vector3()),
    );
  });

  it("refuses what is no whole file", () => {
    const newer = hitMapFile();

    newer[4] = 9;
    expect(() => readHitMap(new ArrayBuffer(3))).toThrow("not a hit map");
    expect(() => readHitMap(newer)).toThrow("version 9");
    expect(() => readHitMap(hitMapFile().subarray(0, -1))).toThrow(
      "hit-map-capture",
    );
  });
});

// The Rust reader has the same file and numbers in its tests:
// crates/hit-map/tests/file.rs
describe("a lookup gives the bits Rust does", () => {
  it.each([
    [
      { state: 0 },
      [-3, 0.1, 0.05],
      [3, -0.1, 0.12],
      {
        part: 1,
        fraction: 0.433_333_329_856_395_67,
        position: new Vector3(
          -0.400_000_020_861_626_1,
          0.013_333_334_028_720_861,
          0.080_333_333_089_947_7,
        ),
      },
    ],
    [
      { state: 0, beyond: 1 },
      [0.2, 2, 0.1],
      [0.2, -2, 0.1],
      {
        part: 2,
        fraction: 0.575_000_001_117_587_1,
        position: new Vector3(0.2, -0.300_000_004_470_348_36, 0.1),
      },
    ],
    [
      { state: 1 },
      [1, 0.9, -1.1],
      [-0.7, -0.6, 0.8],
      {
        part: 2,
        fraction: 0.800_000_002_980_232_2,
        position: new Vector3(
          -0.360_000_005_066_394_73,
          -0.300_000_004_470_348_25,
          0.420_000_005_662_441_33,
        ),
      },
    ],
    [{ state: 1, beyond: 0 }, [-0.3, -0.2, 0], [0.7, 0.4, 0.9], null],
  ])("along a way, %j from %j to %j", (shot, from, end, hit) => {
    const jet = readHitMap(hitMapFile());

    expect(jet.trace(shot, new Vector3(...from), new Vector3(...end))).toEqual(
      hit,
    );
  });
});

describe("ways spread out give the bits Rust does", () => {
  it("around a burst", () => {
    const burst = { state: 1, fragments: 500, rays: 64, seed: 0.25 };
    const tally = readHitMap(hitMapFile()).burst(
      burst,
      new Vector3(0.4, 0.9, -0.2),
    );

    expect([...tally]).toEqual([
      0.396_912_514_851_024_47, 11.965_553_351_555_617, 7.532_217_895_357_986,
    ]);
  });

  it("around a burst that goes through the skin", () => {
    const burst = {
      state: 1,
      fragments: 500,
      rays: 64,
      seed: 0.25,
      depthMeters: 0.5,
    };
    const jet = readHitMap(hitMapFile());
    const at = new Vector3(0.4, 0.9, -0.2);

    expect([...jet.burst(burst, at)]).toEqual([
      1.073_567_401_497_726_1, 13.062_472_736_130_431, 9.589_127_637_966_923,
    ]);
    // Nothing is left to go through
    expect([...jet.burst({ ...burst, depthMeters: 0 }, at)][0]).toBe(
      0.396_912_514_851_024_47,
    );
  });

  it("from far off", () => {
    const areas = readHitMap(hitMapFile()).exposedSquareMeters(
      { state: 0, rays: 100 },
      new Vector3(1, -2, 0.5),
    );

    expect([...areas]).toEqual([
      0.067_143_064_384_952_2, 0.268_576_164_097_095_34,
      0.228_288_828_146_428_3,
    ]);
  });
});

describe("HitMap", () => {
  it("writes to the target it is given", () => {
    const jet = readHitMap(hitMapFile());
    const target = { part: 0, fraction: 0, position: new Vector3() };
    const [from, end] = [
      new Vector3(-3, 0.1, 0.05),
      new Vector3(3, -0.1, 0.12),
    ];

    expect(jet.trace({ state: 0 }, from, end, target)).toBe(target);
    expect(target.part).toBe(1);
  });

  it("adds to the tally it is given", () => {
    const jet = readHitMap(hitMapFile());
    const at = new Vector3(0, 2, 0);
    const once = jet.burst({ state: 0 }, at);
    const twice = jet.burst({ state: 0 }, at, once.slice());

    twice.forEach((hits, part) => expect(hits).toBeCloseTo(once[part] * 2));
  });

  it("finds nothing where a way is not finite", () => {
    const jet = readHitMap(hitMapFile());
    const from = new Vector3(Number.NaN, 0, 0);

    expect(jet.trace({ state: 0 }, from, new Vector3())).toBeNull();
    expect(
      jet.trace({ state: 0 }, new Vector3(), new Vector3(0, Infinity, 0)),
    ).toBeNull();
  });
});
