import { ArrayCamera, PerspectiveCamera } from "three";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Countermeasures } from "../src/Countermeasures";
import { fly, render } from "./flying";

afterEach(() => {
  vi.restoreAllMocks();
});

describe("Countermeasures' list of flares", () => {
  it("says where each is, how it flies and whether it is lit", () => {
    const countermeasures = new Countermeasures();

    countermeasures.group.position.set(1_000, 500, 0);
    render(countermeasures, 0);
    expect(countermeasures.flares).toHaveLength(0);

    countermeasures.release(0);
    render(countermeasures, 1 / 60);

    const { flares } = countermeasures;
    const [flare] = flares;

    // The igniter has still to light it, thrown down at the flight's speed
    expect(flares).toHaveLength(1);
    expect(flare.lit).toBe(false);
    expect(flare.velocity.z).toBeLessThan(-200);
    expect(flare.velocity.y).toBeLessThan(-20);

    fly(countermeasures, 1);

    // The same object, its numbers new
    expect(countermeasures.flares).toBe(flares);
    expect(countermeasures.flares[0]).toBe(flare);
    expect(flare.lit).toBe(true);
    expect(flare.radiusMeters).toBeGreaterThan(0.1);
    expect(flare.ageSeconds).toBeGreaterThan(1);
    expect(flare.position.x).toBeCloseTo(999, 0);
    expect(flare.position.y).toBeLessThan(495);
    expect(flare.position.z).toBeGreaterThan(50);
  });

  it("shrinks its flame before it goes out", () => {
    const countermeasures = new Countermeasures();

    render(countermeasures, 0);
    countermeasures.release(0);
    fly(countermeasures, countermeasures.burnTimeSeconds - 0.6);

    const [flare] = countermeasures.flares;
    const { radiusMeters } = flare;

    fly(countermeasures, 0.6);
    expect(flare.lit).toBe(true);
    expect(flare.radiusMeters).toBeLessThan(radiusMeters / 2);
  });

  it("drops one burnt out, the oldest past the most, and all when cleared", () => {
    const countermeasures = new Countermeasures({
      quality: { flares: 2 },
      timeScale: 1,
    });

    render(countermeasures, 0);

    for (let count = 0; count < 3; count++) {
      countermeasures.release(0);
      render(countermeasures, 0.1);
    }

    expect(countermeasures.flares).toHaveLength(2);

    const [, youngest] = countermeasures.flares;

    countermeasures.setQuality({ flares: 1 });
    expect(countermeasures.flares).toEqual([youngest]);

    fly(countermeasures, countermeasures.burnTimeSeconds + 0.3);
    expect(countermeasures.flares).toHaveLength(0);

    countermeasures.release(0);
    render(countermeasures, 0.1);
    expect(countermeasures.flares).toHaveLength(1);
    countermeasures.clear();
    expect(countermeasures.flares).toHaveLength(0);
  });
});

describe("Countermeasures in a headset", () => {
  it("has the depth test hide the glare there, and only there", () => {
    const countermeasures = new Countermeasures();
    const { material } = countermeasures.glare;
    const eyes = [new PerspectiveCamera(), new PerspectiveCamera()];

    render(countermeasures, 0);
    expect(material.depthTest).toBe(false);

    render(countermeasures, 0, new ArrayCamera(eyes));
    expect(material.depthTest).toBe(true);

    render(countermeasures, 0);
    expect(material.depthTest).toBe(false);
  });
});
