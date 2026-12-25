import { degreesToRadians, Flight } from "@aeronautic/core";
import { describe, expect, it } from "vitest";
import {
  defaultHudSymbols,
  Hud,
  hudAirspeed,
  hudAltitude,
  hudAngleOfAttack,
  hudBank,
  hudBoresight,
  hudFlightPathMarker,
  hudHeading,
  hudPitchLadder,
  hudReadout,
  type HudStyle,
  type HudSymbol,
  hudTape,
  hudText,
} from "../src";
import { drawFrame } from "./drawFrame";

const flying = () =>
  new Flight({
    airspeedMetersPerSecond: 200,
    altitudeMeters: 1500,
    angleOfAttackRadians: 0.05,
    gear: 1,
  });

type Stroke = { x: number; y: number; toX: number; toY: number };

/** The strokes of these symbols alone, and their ink. */
const drawn = (symbols: readonly HudSymbol[], flight = flying()) => {
  const hud = new Hud({ flight, symbols });
  const count = drawFrame(hud);
  const { _strokes, _inks } = hud._pen;
  const strokes: Stroke[] = [];
  const inks: number[][] = [];

  for (let at = 0; at < count * 4; at += 4) {
    const [x, y, toX, toY] = _strokes.subarray(at, at + 4);

    strokes.push({ x, y, toX, toY });
    inks.push([..._inks.subarray(at, at + 4)]);
  }

  return { strokes, inks };
};

const extent = (strokes: readonly Stroke[], axis: "x" | "y") => {
  const ends = strokes.flatMap((stroke) =>
    axis === "x" ? [stroke.x, stroke.toX] : [stroke.y, stroke.toY],
  );

  return Math.max(...ends) - Math.min(...ends);
};

const SYMBOLS: readonly [string, (style: HudStyle) => HudSymbol][] = [
  ["boresight", hudBoresight],
  ["pitchLadder", hudPitchLadder],
  ["flightPathMarker", hudFlightPathMarker],
  ["airspeed", hudAirspeed],
  ["altitude", hudAltitude],
  ["heading", hudHeading],
  ["bank", hudBank],
  ["angleOfAttack", hudAngleOfAttack],
  ["readout", (style) => hudReadout({ value: () => 42, ...style })],
  ["tape", (style) => hudTape({ value: () => 42, ...style })],
  ["text", (style) => hudText({ text: "GEAR", ...style })],
];

describe.each(SYMBOLS)("the style of %s", (_name, create) => {
  it("colours, dims and widens its strokes", () => {
    const { inks } = drawn([
      create({
        chromaticity: [0.64, 0.33],
        brightness: 0.5,
        lineWidthScale: 2,
      }),
    ]);

    expect(inks.length).toBeGreaterThan(0);

    for (const [red, green, , width] of inks) {
      expect(red).toBeGreaterThan(green * 5);
      expect(red * 0.2126 + green * 0.7152).toBeCloseTo(0.5, 1);
      expect(width).toBe(2);
    }
  });

  it("hides it, or asks each frame", () => {
    expect(drawn([create({ visible: false })]).strokes).toHaveLength(0);

    const flight = flying();
    const hud = new Hud({
      flight,
      symbols: [create({ visible: ({ flight: values }) => values.gear > 0 })],
    });

    expect(drawFrame(hud)).toBeGreaterThan(0);

    flight.set({ gear: 0 });

    expect(drawFrame(hud)).toBe(0);
  });

  it("scales it", () => {
    const plain = drawn([create({})]).strokes;
    const large = drawn([create({ scale: 1.5 })]).strokes;

    expect(extent(large, "x")).toBeGreaterThan(extent(plain, "x") * 1.05);
  });
});

describe("what lies on the world", () => {
  it("keeps the approach bracket's angles whatever its scale", () => {
    const plain = drawn([hudAngleOfAttack()]).strokes;
    const large = drawn([hudAngleOfAttack({ scale: 3 })]).strokes;

    expect(extent(large, "y")).toBeCloseTo(extent(plain, "y"));
  });

  it("keeps the ladder's middle on the nose's bearing when told to", () => {
    const flight = new Flight({ sideslipRadians: 0.05 });
    const middleOf = (follows: "flightPath" | "boresight") => {
      const [left, right] = drawn(
        [hudPitchLadder({ follows })],
        flight,
      ).strokes.filter(({ x, toX }) => Math.abs(toX - x) > 0.08);

      return (left.x + right.toX) / 2;
    };

    expect(middleOf("boresight")).toBeCloseTo(0);
    expect(middleOf("flightPath")).toBeCloseTo(Math.tan(0.05), 3);
  });
});

describe("taking a default symbol's place", () => {
  it("draws the one put on by hand, and the default once that is off", () => {
    const hud = new Hud({ flight: flying() });
    const all = drawFrame(hud);
    const hidden = hud.addSymbol(hudBank({ visible: false }));
    const without = drawFrame(hud);

    expect(all - without).toBe(drawn([hudBank()]).strokes.length);

    hidden.remove();

    expect(drawFrame(hud)).toBe(all);
  });

  it("does so whichever was put on first", () => {
    const own = hudBank({ visible: false });
    const first = drawn([own, ...defaultHudSymbols()]).strokes.length;
    const last = drawn([...defaultHudSymbols(), own]).strokes.length;

    expect(first).toBe(last);
  });

  it("starts a readout from the default of its name", () => {
    const flight = new Flight({ loadFactor: 3.2 });
    const named = drawn([hudReadout({ name: "loadFactor" })], flight).strokes;
    const moved = drawn(
      [hudReadout({ name: "loadFactor", position: [0, 0] })],
      flight,
    ).strokes;

    expect(named).toHaveLength(moved.length);
    expect(moved[0].x - named[0].x).toBeCloseTo(0.18);
  });

  it("shows two of a kind when both were put on by hand", () => {
    const one = drawn([hudBoresight()]).strokes.length;

    expect(drawn([hudBoresight(), hudBoresight()]).strokes).toHaveLength(
      one * 2,
    );
  });
});

describe("the shapes", () => {
  it("draws the box of a scale alone, or its scale alone", () => {
    const full = drawn([hudAirspeed()]).strokes.length;
    const box = drawn([hudAirspeed({ display: "box" })]).strokes.length;
    const scale = drawn([hudAirspeed({ display: "scale" })]).strokes.length;

    expect(box).toBeLessThan(scale);
    expect(scale).toBeLessThan(full);
  });

  it("starts a scale where it is told", () => {
    const flight = new Flight({ throttle: 0 });
    const ticks = (leastValue: number) =>
      drawn(
        [
          hudTape({
            value: (now) => now.flight.throttle,
            display: "scale",
            ticksPerNumber: 100,
            leastValue,
          }),
        ],
        flight,
      ).strokes.filter(({ toY }) => toY < -0.036);

    // The field's own middle is under the boresight
    expect(ticks(-Infinity).length).toBeGreaterThan(ticks(0).length);
  });

  it("puts the bank's arc along the top", () => {
    const below = drawn([hudBank()]).strokes;
    const above = drawn([hudBank({ side: "top" })]).strokes;

    expect(above[0].y).toBeGreaterThan(0);
    expect(below[0].y).toBeLessThan(0);
  });

  it("numbers a heading in whole degrees when they are not all tens", () => {
    const inTens = drawn([hudHeading()]).strokes.length;
    const inFives = drawn([hudHeading({ ticksPerNumber: 1 })]).strokes.length;

    expect(inFives).toBeGreaterThan(inTens);
  });

  it("takes a symbol's style as it is now, changed on the symbol", () => {
    const symbol = hudBoresight();
    const hud = new Hud({ flight: flying(), symbols: [symbol] });

    drawFrame(hud);
    symbol.chromaticity = [0.64, 0.33];
    symbol.scale = 2;
    drawFrame(hud);

    expect(hud._pen._inks[0]).toBeGreaterThan(1);
    expect(hud._pen._strokes[0]).toBeCloseTo(-0.02);
  });

  it("rounds the glass and the field no further than a circle", () => {
    const hud = new Hud({
      glassWidthMeters: 0.2,
      glassHeightMeters: 0.1,
      glassCornerMeters: 9,
      fieldElevationRadians: 0,
      fieldCornerRadians: degreesToRadians(80),
    });
    const { x: glass, y: field } = hud._uniforms.corners.value;

    expect(glass).toBeCloseTo(0.05);
    expect(field).toBeCloseTo(Math.tan(degreesToRadians(11)));
  });
});
