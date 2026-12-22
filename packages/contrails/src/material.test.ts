import { describe, expect, it } from "vitest";
import { fold_direction, puff_texel } from "./material";

describe("fold_direction", () => {
  it("keeps every direction, the ones pointing back too", () => {
    const folded = new Float32Array(2);

    for (let index = 0; index < 200; index++) {
      // Evenly round the sphere
      const z = 1 - (2 * index + 1) / 200;
      const turn = index * 2.39996;
      const across = Math.sqrt(1 - z * z);
      const [x, y] = [across * Math.cos(turn), across * Math.sin(turn)];

      fold_direction(x * 3, y * 3, z * 3, folded, 0);

      // Unfolded as the shader does it
      const [u, v] = folded;
      const w = 1 - Math.abs(u) - Math.abs(v);
      const under = Math.max(-w, 0);
      const back = [u + (u < 0 ? under : -under), v + (v < 0 ? under : -under)];
      const size = Math.hypot(back[0], back[1], w);

      expect(back[0] / size).toBeCloseTo(x, 5);
      expect(back[1] / size).toBeCloseTo(y, 5);
      expect(w / size).toBeCloseTo(z, 5);
    }
  });
});

describe("puff_texel", () => {
  it("starts a new layer every 1024 puffs, a row for each block", () => {
    // Two engines: four rows a layer
    expect(puff_texel(1023, 0, 2)).toBe(1023 * 4);
    expect(puff_texel(0, 1, 2)).toBe(1024 * 4);
    expect(puff_texel(1024, 0, 2)).toBe(4 * 1024 * 4);
    expect(puff_texel(1025, 3, 2)).toBe((7 * 1024 + 1) * 4);
  });
});
