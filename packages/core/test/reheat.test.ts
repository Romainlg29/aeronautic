import { describe, expect, it } from "vitest";
import {
  clampThrottle,
  REHEAT_FIRST_ZONE,
  REHEAT_LIGHT_OFF,
  reheatShare,
  THROTTLE_MAX,
} from "../src/reheat";

describe("reheatShare", () => {
  it("is out on dry thrust, up to the detent", () => {
    expect(reheatShare(0)).toBe(0);
    expect(reheatShare(0.99)).toBe(0);
    expect(reheatShare(1)).toBe(0);
  });

  it("is full at the stop", () => {
    expect(reheatShare(THROTTLE_MAX)).toBeCloseTo(1, 9);
  });

  it("lights its first zone with a thump, then stages in", () => {
    const lit = reheatShare(1 + REHEAT_LIGHT_OFF);

    expect(lit).toBeGreaterThanOrEqual(REHEAT_FIRST_ZONE);
    expect(lit).toBeLessThan(0.5);

    let last = 0;

    for (let throttle = 1; throttle <= THROTTLE_MAX; throttle += 0.005) {
      const share = reheatShare(throttle);

      expect(share).toBeGreaterThanOrEqual(last);
      last = share;
    }
  });

  it("is always lit for an engine with no detent", () => {
    expect(reheatShare(0, 0)).toBe(1);
    expect(reheatShare(0.5, -1)).toBe(1);
  });

  it("holds the throttle in its travel", () => {
    expect(clampThrottle(-1)).toBe(0);
    expect(clampThrottle(1.05)).toBe(1.05);
    expect(clampThrottle(3)).toBe(THROTTLE_MAX);
    expect(clampThrottle(Number.NaN)).toBe(0);
  });
});
