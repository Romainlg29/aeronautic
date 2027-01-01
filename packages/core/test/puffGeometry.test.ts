import { describe, expect, it } from "vitest";
import { foldDirection } from "../src/puffs/foldDirection";
import { puffTexel } from "../src/puffs/puffGeometry";

describe("foldDirection", () => {
  it("keeps every direction, the ones pointing back too", () => {
    const folded = new Float32Array(2);

    for (let index = 0; index < 200; index++) {
      // Evenly round the sphere
      const z = 1 - (2 * index + 1) / 200;
      const turn = index * 2.39996;
      const across = Math.sqrt(1 - z * z);
      const [x, y] = [across * Math.cos(turn), across * Math.sin(turn)];

      foldDirection({ x: x * 3, y: y * 3, z: z * 3 }, folded, 0);

      // Unfolded as the shader does it
      const [horizontal, vertical] = folded;
      const weight = 1 - Math.abs(horizontal) - Math.abs(vertical);
      const under = Math.max(-weight, 0);
      const back = [
        horizontal + (horizontal < 0 ? under : -under),
        vertical + (vertical < 0 ? under : -under),
      ];
      const size = Math.hypot(back[0], back[1], weight);

      expect(back[0] / size).toBeCloseTo(x, 5);
      expect(back[1] / size).toBeCloseTo(y, 5);
      expect(weight / size).toBeCloseTo(z, 5);
    }
  });
});

describe("puffTexel", () => {
  it("starts a new layer every 1024 puffs, a row for each block", () => {
    // Two engines: four rows a layer
    expect(puffTexel(1023, 0, 2)).toBe(1023 * 4);
    expect(puffTexel(0, 1, 2)).toBe(1024 * 4);
    expect(puffTexel(1024, 0, 2)).toBe(4 * 1024 * 4);
    expect(puffTexel(1025, 3, 2)).toBe((7 * 1024 + 1) * 4);
  });
});
