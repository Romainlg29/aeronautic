import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { effectClock, EffectTimer } from "../src/EffectClock";

let now = 0;

beforeEach(() => {
  now = 1000;
  vi.spyOn(performance, "now").mockImplementation(() => now);
});

afterEach(() => {
  effectClock.timeScale = 1;
  vi.restoreAllMocks();
});

describe("EffectTimer", () => {
  it("counts from its first frame", () => {
    const timer = new EffectTimer();

    expect(timer.step(1)).toBe(0);

    now += 20;

    expect(timer.step(1)).toBeCloseTo(0.02);
    expect(timer.timeSeconds).toBeCloseTo(0.02);
  });

  it("runs at the shared clock's rate times its own", () => {
    const timer = new EffectTimer();

    timer.step(0.5);
    effectClock.timeScale = 0.5;
    now += 100;

    expect(timer.since(0.5)).toBeCloseTo(0.025);
    expect(timer.step(0.5)).toBeCloseTo(0.025);
  });

  it("does not make up for a pause when it ends", () => {
    const timer = new EffectTimer();

    timer.step(1);
    effectClock.timeScale = 0;
    now += 5000;

    expect(timer.step(1)).toBe(0);

    effectClock.timeScale = 1;
    now += 16;

    expect(timer.step(1)).toBeCloseTo(0.016);
  });

  it("counts no more of a long frame than it is told to", () => {
    const timer = new EffectTimer();

    timer.step(1, 0.1);
    now += 5000;

    expect(timer.step(1, 0.1)).toBeCloseTo(0.1);
  });
});
