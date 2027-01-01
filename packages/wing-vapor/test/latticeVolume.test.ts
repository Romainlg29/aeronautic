import { describe, expect, it } from "vitest";
import {
  buildLattice,
  getLatticeVolume,
  LATTICE_CELLS,
} from "../src/latticeVolume";

describe("buildLattice", () => {
  const cells = buildLattice();

  it("spreads its cells evenly from 0 to 1, as the hash it stands for", () => {
    const quarters = [0, 0, 0, 0];

    for (const cell of cells) quarters[Math.floor(cell / 64)]++;
    for (const count of quarters) {
      expect(count / cells.length).toBeCloseTo(0.25, 1);
    }
  });

  it("has no two neighbours alike more often than chance", () => {
    for (const step of [1, LATTICE_CELLS, LATTICE_CELLS ** 2]) {
      let product = 0;

      for (let index = 0; index < cells.length; index++) {
        const next = cells[(index + step) % cells.length];

        product += (cells[index] / 255 - 0.5) * (next / 255 - 0.5);
      }

      // An even spread's variance is a twelfth
      expect(Math.abs((product / cells.length) * 12)).toBeLessThan(0.03);
    }
  });

  it("is the same on every run, and shared", () => {
    expect(buildLattice()).toEqual(cells);
    expect(getLatticeVolume()).toBe(getLatticeVolume());
  });
});
