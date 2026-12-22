import { describe, expect, it } from "vitest";
import { anchorAdrift, MAX_ANCHOR_DISTANCE_METERS } from "../src/plumeAnchor";

// A nozzle on a fighter offshore of Corsica, in the geocentric frame the scene
// is actually built in
const NOZZLE: [number, number, number] = [4671000, 702000, 4262000];

const at = (x: number, y: number, z: number) => ({ x, y, z });

describe("anchorAdrift", () => {
  it("is content with an anchor on the nozzle itself", () => {
    expect(anchorAdrift(at(...NOZZLE), ...NOZZLE)).toBe(false);
  });

  it("is content across a formation", () => {
    const [x, y, z] = NOZZLE;

    expect(anchorAdrift({ x, y, z }, x + 300, y - 200, z + 50)).toBe(false);
  });

  // The failure this exists for: a nozzle read before its aircraft was placed
  // reads as a few metres from the scene's origin, and an anchor planted there
  // is a whole planet from the nozzles it goes on to measure
  it("catches an anchor left at the scene's origin", () => {
    expect(anchorAdrift({ x: -14.2, y: 0, z: 0 }, ...NOZZLE)).toBe(true);
  });

  it("turns over at the distance it says it does", () => {
    const [x, y, z] = NOZZLE;

    const inside = MAX_ANCHOR_DISTANCE_METERS - 1;
    const outside = MAX_ANCHOR_DISTANCE_METERS + 1;

    expect(anchorAdrift({ x, y, z }, x + inside, y, z)).toBe(false);
    expect(anchorAdrift({ x, y, z }, x + outside, y, z)).toBe(true);
  });
});
