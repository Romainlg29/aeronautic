import { describe, expect, it } from "vitest";
import { defaultProgram, programReleases } from "../src/program";

describe("programReleases", () => {
  it("lets go the burst times the salvo", () => {
    const releases = programReleases(defaultProgram(), 2);

    expect(releases).toHaveLength(8);
    expect(releases.map((release) => release.timeSeconds)).toEqual([
      0, 0.25, 1, 1.25, 2, 2.25, 3, 3.25,
    ]);
  });

  it("takes turns, from the one asked", () => {
    const releases = programReleases(defaultProgram(), 2, 1);

    expect(releases.map((release) => release.dispenser)).toEqual([
      1, 0, 1, 0, 1, 0, 1, 0,
    ]);
  });

  it("keeps to one dispenser, not alternating", () => {
    const releases = programReleases(
      { ...defaultProgram(), alternate: false },
      2,
      1,
    );

    expect(new Set(releases.map((release) => release.dispenser))).toEqual(
      new Set([1]),
    );
  });

  it("lets nothing go for an empty program", () => {
    expect(programReleases({ ...defaultProgram(), salvo: 0 }, 2)).toEqual([]);
  });
});
