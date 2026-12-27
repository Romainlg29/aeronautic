import { degreesToRadians, Flight } from "@aeronautic/core";
import { Vector2, Vector3 } from "three";
import { describe, expect, it, vi } from "vitest";
import {
  Hud,
  type HudOptions,
  hudFlightPathMarker,
  hudPitchLadder,
  hudReadout,
  type HudSituation,
} from "../src";
import { drawFrame } from "./drawFrame";

/** What a HUD's symbols are given, turned and flown so. */
const situationOf = (
  attitude: readonly [pitch: number, yaw: number, roll: number],
  options: HudOptions = {},
): HudSituation => {
  const hud = new Hud({ flight: new Flight(), symbols: [], ...options });
  let seen: HudSituation | undefined;

  hud.addSymbol({ draw: (_pen, situation) => (seen = situation) });
  hud.group.rotation.set(...attitude, "YXZ");
  drawFrame(hud);

  return seen!;
};

describe("the attitude", () => {
  it("is nose up, right wing down and clockwise of north", () => {
    const situation = situationOf([0.2, -0.5, -0.3]);

    expect(situation.pitchRadians).toBeCloseTo(0.2);
    expect(situation.headingRadians).toBeCloseTo(0.5);
    expect(situation.bankRadians).toBeCloseTo(0.3);
  });

  it("is against the ground under it, wherever that is on a globe", () => {
    const situation = situationOf([0, 0, 0], {
      worldUp: [1, 0, 0],
      worldNorth: [0, 0, -1],
    });

    // Up is to its right: it lies on its left side
    expect(situation.bankRadians).toBeCloseTo(-Math.PI / 2);
    expect(situation.headingRadians).toBeCloseTo(0);
  });

  it("follows a model that faces another way", () => {
    const situation = situationOf([0, 0, 0], {
      frame: { forward: [1, 0, 0], up: [0, 1, 0] },
    });

    expect(situation.headingRadians).toBeCloseTo(Math.PI / 2);
    expect(situation.pitchRadians).toBeCloseTo(0);
  });

  it("stays finite straight up", () => {
    const situation = situationOf([Math.PI / 2, 0, 0]);

    expect(situation.pitchRadians).toBeCloseTo(Math.PI / 2);
    expect(situation.headingRadians).toBeCloseTo(0);
    expect(situation.bankRadians).toBeCloseTo(0);
  });
});

describe("the flight path", () => {
  it("is under the nose by the angle of attack, and level if they match", () => {
    const flight = new Flight({ angleOfAttackRadians: 0.1 });
    const situation = situationOf([0.1, 0, 0], { flight });

    expect(situation.flightPathY).toBeCloseTo(-Math.tan(0.1));
    expect(situation.climbRadians).toBeCloseTo(0);
  });

  it("is to the right with the air coming from there", () => {
    const flight = new Flight({ sideslipRadians: 0.05 });
    const situation = situationOf([0, 0, 0], { flight });

    expect(situation.flightPathX).toBeCloseTo(Math.tan(0.05));
    expect(situation.trackRadians).toBeCloseTo(0.05);
  });
});

describe("the symbols on the world", () => {
  it("has the horizon where a far point level with the eye is seen", () => {
    const hud = new Hud({ flight: new Flight(), symbols: [hudPitchLadder()] });
    const level = new Vector3(0, 0, -1e6);
    const at = new Vector2();
    let isAhead = false;

    hud.addSymbol({
      draw: (_pen, situation) => {
        isAhead = situation.project(level, at);
      },
    });
    hud.group.rotation.set(0.1, 0, -0.4, "YXZ");
    drawFrame(hud);

    expect(isAhead).toBe(true);

    // Some stroke's line passes through it: the horizon, broken in its middle
    const strokes = hud._pen._strokes.subarray(0, hud._pen.count * 4);
    let nearest = Infinity;

    for (let index = 0; index < strokes.length; index += 4) {
      const [x, y, toX, toY] = strokes.subarray(index, index + 4);
      const length = Math.hypot(toX - x, toY - y);

      if (length < 0.05) continue;

      nearest = Math.min(
        nearest,
        Math.abs((at.x - x) * (toY - y) - (at.y - y) * (toX - x)) / length,
      );
    }

    expect(nearest).toBeLessThan(1e-4);
  });

  it("keeps rungs in the field in a hard turn, the flight path out of it", () => {
    const flight = new Flight({ angleOfAttackRadians: degreesToRadians(20) });
    const hud = new Hud({ flight, symbols: [hudPitchLadder()] });

    hud.group.rotation.set(0.2, 0, -1.2, "YXZ");

    // The horizon alone is two strokes
    expect(drawFrame(hud)).toBeGreaterThan(20);
  });

  it("does not find what is behind", () => {
    const situation = situationOf([0, 0, 0]);

    expect(situation.project(new Vector3(0, 0, 10), new Vector2())).toBe(false);
  });

  it("crosses the marker out once it is held at the field's edge", () => {
    const flight = new Flight({ angleOfAttackRadians: 0.1 });
    const hud = new Hud({ flight, symbols: [hudFlightPathMarker()] });
    const inField = drawFrame(hud);

    flight.set({ angleOfAttackRadians: degreesToRadians(40) });

    expect(drawFrame(hud)).toBe(inField + 2);
  });
});

describe("Hud", () => {
  it("shows nothing from past the glass, and again from the seat", () => {
    const hud = new Hud({ flight: new Flight() });

    expect(drawFrame(hud)).toBeGreaterThan(100);
    expect(drawFrame(hud, new Vector3(0, 0, -2))).toBe(0);
    expect(drawFrame(hud)).toBeGreaterThan(100);
  });

  it("takes a symbol off once, though it was put on twice", () => {
    const hud = new Hud({ flight: new Flight(), symbols: [] });
    const symbol = hudReadout({ value: () => 1 });
    const first = hud.addSymbol(symbol);

    hud.addSymbol(symbol);

    const both = drawFrame(hud);

    first.remove();
    first.remove();

    expect(drawFrame(hud)).toBe(both / 2);
  });

  it("keeps the most it pulled until it is reset, and says so", () => {
    const flight = new Flight({ loadFactor: 6.2 });
    const hud = new Hud({ flight });
    const changed = vi.fn<() => void>();

    hud.subscribe(changed);
    drawFrame(hud);
    flight.set({ loadFactor: 1 });
    drawFrame(hud);

    expect(hud.state.peakLoadFactor).toBe(6.2);

    hud.resetPeakLoadFactor();

    expect(hud.state.peakLoadFactor).toBe(1);
    expect(changed).toHaveBeenCalledTimes(2);
  });

  it("replaces its settings: one left out is back at its default", () => {
    const hud = new Hud({ units: "metric", glassTiltRadians: 0 });

    hud.setSettings({ units: "metric" });

    expect(hud.settings).toEqual({ units: "metric" });
    expect(hud._uniforms.glassNormal.value.y).toBeLessThan(0);
  });

  it("reads either airspeed", () => {
    const flight = new Flight({
      altitudeMeters: 11_000,
      airspeedMetersPerSecond: 236,
    });

    expect(
      situationOf([0, 0, 0], { flight, airspeedReference: "true" })
        .airspeedMetersPerSecond,
    ).toBe(236);
    expect(
      situationOf([0, 0, 0], { flight }).airspeedMetersPerSecond,
    ).toBeLessThan(140);
  });

  it("is as steady a thousand kilometres from the origin", () => {
    const hud = new Hud({ flight: new Flight() });

    hud.group.position.set(1e6, 1e6, 1e6);
    drawFrame(hud, new Vector3(0.02, 0, 0));

    expect(hud._uniforms.eye.value.x).toBeCloseTo(0.02, 6);
  });
});
