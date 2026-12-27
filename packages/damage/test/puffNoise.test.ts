import { describe, expect, it } from "vitest";
import { buildPuffNoise } from "../src/puffs/puffNoise";

const TEXELS = 48;

describe("The billows' noise", () => {
  const noise = buildPuffNoise();

  const at = (x: number, y: number, z: number) =>
    noise[(z * TEXELS + y) * TEXELS + x];

  it("uses the whole of a byte", () => {
    expect(Math.min(...noise.subarray(0, 60_000))).toBeLessThan(40);
    expect(noise.includes(0)).toBe(true);
    expect(noise.includes(255)).toBe(true);
  });

  it("meets itself across the tile's faces", () => {
    let across = 0;
    let within = 0;

    for (let y = 0; y < TEXELS; y++) {
      for (let z = 0; z < TEXELS; z++) {
        across += Math.abs(at(0, y, z) - at(TEXELS - 1, y, z));
        within += Math.abs(at(20, y, z) - at(21, y, z));
      }
    }

    expect(across).toBeLessThan(within * 2);
  });
});
