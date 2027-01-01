import { Matrix4, Plane, Vector3 } from "three";
import { describe, expect, it } from "vitest";
import type { LiftSpread, SolvedLift } from "../src/solved/liftSpread";
import { SeaWash } from "../src/spray/SeaWash";
import { defaultVaporAir, defaultVaporAirframe } from "../src/types";
import { vaporDeficit } from "../src/vaporField";
import { SHAPE_STATIONS } from "@aeronautic/core";
import { WingVapor } from "../src/WingVapor";
import type { WingVaporSettings } from "../src/wingVaporOptions";

const STRIPS = 14;
const HALF_SPAN = defaultVaporAirframe().spanMeters / 2;
const WIDTH = HALF_SPAN / STRIPS;

/** The same for both Mach numbers: each strip's by its number, then the rest */
const strips = (at: (strip: number) => number, rest = 0): number[] => {
  const one = Array.from({ length: STRIPS }, (_unused, strip) => at(strip));

  return [...one, rest, ...one, rest];
};
const none = strips(() => 0);
const isOutboard = (strip: number) => strip >= STRIPS / 2;

// 40 m² a radian over a flat wing, and at the last angle 4 m² of vortices, all
// of them on the outer half
const spread: LiftSpread = {
  edgesMeters: Array.from(
    { length: STRIPS + 1 },
    (_unused, edge) => edge * WIDTH,
  ),
  strips: {
    alpha: strips(() => 20 / STRIPS),
    leadingEdge: none,
    pull: strips(() => -0.2, 0),
    flaps: strips((strip) => (isOutboard(strip) ? 0 : 0.5)),
    roll: strips((strip) => (isOutboard(strip) ? -0.3 : 0)),
    rollRate: strips((strip) => -strip),
    slip: none,
    slipForAlpha: none,
    vortex: strips((strip) => (isOutboard(strip) ? 1 / STRIPS : 0)),
  },
  attached: [0, 0.2, 0, 0.2],
  vortexSquareMeters: [0, 4, 0, 4],
  leadingEdge: [0, 0],
  controls: [1, 1],
};
const lift: SolvedLift = {
  machs: [0.2, 0.9],
  anglesOfAttackRadians: [0, 0.2],
  liftSquareMeters: [0, 12, 0, 12],
  spread,
};

const PULL: WingVaporSettings = {
  ...defaultVaporAir(),
  airspeedMetersPerSecond: 200,
  angleOfAttackRadians: 0.2,
  relativeHumidity: 0.9,
};

const solved = (settings: WingVaporSettings = {}) =>
  new WingVapor({ ...PULL, ...settings, lift });

/** What it lifts over the dynamic pressure, square metres */
const lifted = ({ state }: WingVapor) =>
  state.flight.liftNewtons /
  (0.5 *
    state.air.densityKilogramsPerCubicMeter *
    state.field.speedMetersPerSecond ** 2);

/** Near the tip and near the root, on one wing */
const outer = Math.round((SHAPE_STATIONS - 1) * 0.8);
const inner = Math.round((SHAPE_STATIONS - 1) * 0.2);

describe("a lift that says where it is", () => {
  it("adds up to what the table lifts with the stick let go of", () => {
    expect(lifted(solved())).toBeCloseTo(12, 4);
    expect(lifted(solved({ angleOfAttackRadians: 0.1 }))).toBeCloseTo(6, 4);
  });

  it("has what the elevons and the flaps add", () => {
    expect(lifted(solved({ pitch: 1 }))).toBeCloseTo(12 - 0.4 * STRIPS, 4);

    const flaps = solved({ flaps: 1 }).state.carried!;
    const without = solved().state.carried!;

    expect(flaps.positive[inner]).toBeGreaterThan(without.positive[inner]);
    expect(flaps.positive[outer]).toBeCloseTo(without.positive[outer], 5);
  });

  it("loads the left wing, at +z, with the stick right", () => {
    const { carried, field } = solved({ roll: 1 }).state;

    expect(carried!.positive[outer]).toBeGreaterThan(carried!.negative[outer]);
    expect(carried!.positive[inner]).toBeCloseTo(carried!.negative[inner], 5);
    expect(field.slipBias).toBeGreaterThan(0);

    const left = solved({ roll: -1 }).state.carried!;

    expect([...left.negative]).toEqual([...carried!.positive]);
  });

  it("sheds nothing from a tail it does not have", () => {
    const lifting = strips(() => 20 / STRIPS, 2);
    const vapor = new WingVapor({
      ...PULL,
      lift: {
        ...lift,
        spread: { ...spread, strips: { ...spread.strips, alpha: lifting } },
      },
    });

    expect(vapor.state.shape.secondary ?? null).toBeNull();
    expect(vapor.state.field.secondCirculation).toBe(0);
  });
});

describe("what is drawn of it", () => {
  it("draws the sheet deeper over the more loaded wing", () => {
    const { state } = solved({ roll: 1, angleOfAttackRadians: 0.1 });
    const { shape } = state;
    const out = (shape.semispanMeters * outer) / (SHAPE_STATIONS - 1);
    const aft = shape.leadingMeters[outer] + shape.chordMeters[outer] / 2;
    const up = shape.midMeters[outer] + 0.3;

    expect(vaporDeficit(state, aft, up, out)).toBeGreaterThan(
      vaporDeficit(state, aft, up, -out),
    );
  });

  it("grows the leading edge's vortex where that lift is", () => {
    const { growth } = solved().state.path;

    expect(growth[inner]).toBeLessThan(0.5);
    expect(growth.at(-1)).toBeCloseTo(1, 1);
  });

  it("is read again as it flies, and left alone while nothing changes", () => {
    const vapor = solved();
    const first = vapor.shape.loading[inner];
    const version = vapor._solved!.version;

    vapor.setSettings({ ...vapor.settings });
    expect(vapor._solved!.version).toBe(version);

    vapor.setSettings({ ...vapor.settings, flaps: 1 });
    expect(vapor.shape.loading[inner]).not.toBe(first);
  });
});

describe("a lift that does not say where it is", () => {
  it("is estimated again once the solved one is taken off", () => {
    const vapor = solved({ roll: 1 });
    const estimated = new WingVapor({ ...PULL, roll: 1 });

    vapor.setLift(null);

    expect(vapor.state.field).toEqual(estimated.state.field);
    expect(vapor.state.shape).toEqual(estimated.state.shape);
    expect(vapor.state.carried).toBeNull();
  });

  it("is flown as before without the spread", () => {
    const vapor = new WingVapor({
      ...PULL,
      roll: 1,
      lift: { ...lift, spread: null },
    });
    const { carried, path, shape } = vapor.state;

    expect(lifted(vapor)).toBeCloseTo(12, 4);
    expect(carried).toBeNull();
    expect([...path.growth].every((value) => value === 1)).toBe(true);
    expect([...(shape.asymmetry ?? [0])].every((value) => value === 0)).toBe(
      true,
    );
  });
});

describe("the box round a solved lift's vapor", () => {
  it.each([
    { roll: 1 },
    { pitch: 1 },
    { flaps: 1, roll: -1 },
    { angleOfAttackRadians: 0, roll: 1 },
    { rollRateRadiansPerSecond: 3 },
  ])("holds all that fogs: %o", (settings) => {
    const { state } = solved(settings);
    const { min, max } = state.bounds;
    const needed = Math.max(state.field.saturationDeficit, 0.02);
    let outside = 0;

    for (let index = 0; index < 60 * 24 * 60; index++) {
      const point = [
        -8 + (index % 60) * 0.4,
        -2 + (Math.floor(index / 60) % 24) * 0.17,
        -9 + Math.floor(index / 1440) * 0.3,
      ] as const;
      const isInside = point.every(
        (value, axis) => value >= min[axis] && value <= max[axis],
      );

      if (!isInside && vaporDeficit(state, ...point) > needed * 1.05) outside++;
    }

    expect(outside).toBe(0);
  });
});

describe("the sea under a solved lift", () => {
  const washOf = (settings: WingVaporSettings) => {
    const { state } = solved({ altitudeMeters: 0, ...settings });
    const wash = new SeaWash();
    const right = new Vector3(0, 0, -1);

    wash.follow(
      state,
      new Matrix4(),
      new Plane(new Vector3(0, 1, 0), 4),
      right,
    );
    wash.blow(state, { windSpeedMetersPerSecond: 0 } as never);

    return wash;
  };
  const strongest = (winds: number[]) =>
    winds.reduce((most, wind) => Math.max(most, Math.abs(wind)), 0);

  it("is blown on alike by both wings, and harder by the loaded one", () => {
    const level = [...washOf({}).winds];
    const rolling = [...washOf({ roll: 1 }).winds];
    const half = level.length / 2;

    expect(strongest(level.slice(0, half))).toBeCloseTo(
      strongest(level.slice(half)),
      4,
    );

    // The first lanes are on the left
    expect(strongest(rolling.slice(0, half))).toBeGreaterThan(
      strongest(rolling.slice(half)),
    );
  });
});
