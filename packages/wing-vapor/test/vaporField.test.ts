import { Line3, Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { angleOfAttackForLoad } from "../src/aerodynamics";
import { moistAir } from "@aeronautic/core";
import { shapeStation, trapezoidShape, type WingShape } from "../src/wingShape";
import { conePocket } from "../src/field/cone";
import { edgeDeficit } from "../src/field/edgeVortices";
import { vaporDeficit, vaporState } from "../src/vaporField";
import { wingDeficit } from "../src/field/wingSheet";
import { type VaporGeometry } from "../src/vaporTypes";
import {
  defaultVaporAirframe,
  type VaporAir,
  type VaporFlight,
} from "../src/types";

const airframe = defaultVaporAirframe();
const humid: VaporAir = {
  altitudeMeters: 0,
  temperatureOffsetKelvin: 10,
  relativeHumidity: 0.9,
};
const dry: VaporAir = { ...humid, relativeHumidity: 0.2 };
const look = { humiditySpread: 0.05 };

/**
 * The vapour of the default airframe, unless given another wing.
 * @param flight How it flies
 * @param air The day
 * @param shape The wing
 * @returns The state
 */
const stateOf = (flight: VaporFlight, air = humid, shape?: WingShape) =>
  vaporState({ airframe, flight, air, look, shape });

/** How far a point is from the straight line between two others */
const offLine = (
  point: readonly number[],
  from: readonly number[],
  to: readonly number[],
) => {
  const start = new Vector3().fromArray(from);
  const line = new Line3(start, new Vector3().fromArray(to));
  const at = new Vector3().fromArray(point);

  return line.closestPointToPoint(at, true, new Vector3()).distanceTo(at);
};

/** Points round the wing and a little behind it */
const roundWing = Array.from({ length: 61 * 41 * 41 }, (_unused, index) => [
  -7 + Math.floor(index / (41 * 41)) * 0.4,
  -1 + (Math.floor(index / 41) % 41) * 0.1,
  -8 + (index % 41) * 0.4,
]);

/**
 * A flight pulling a given load at a given speed.
 * @param speed The airspeed
 * @param loadFactor The load factor
 * @param air The day
 * @returns The flight
 */
const pulling = (
  speed: number,
  loadFactor: number,
  air = humid,
): VaporFlight => ({
  airspeedMetersPerSecond: speed,
  angleOfAttackRadians: angleOfAttackForLoad(
    airframe,
    loadFactor,
    speed,
    moistAir(
      air.altitudeMeters,
      air.relativeHumidity,
      air.temperatureOffsetKelvin,
    ),
  ),
});

describe("vaporState's tips", () => {
  it("draws nothing in dry air short of a hard pull", () => {
    expect(stateOf(pulling(180, 3, dry), dry).visible).toBe(false);
  });

  it("trails the tips in a hard pull, and not in a gentle one", () => {
    const hard = stateOf(pulling(170, 7)).field;
    const gentle = stateOf(pulling(170, 1)).field;

    expect(hard.tipReachMeters).toBeGreaterThan(10);
    expect(gentle.tipReachMeters).toBe(0);
  });

  it("trails a thread from the tip that swells as it rolls up", () => {
    const state = stateOf(pulling(170, 7));
    const { field } = state;
    const points = state.trails.positive;

    // How wide the fogging tube is at one point of the trail, straight up
    // from its axis
    const width = (point: number) => {
      const [x, y, z] = points.slice(point * 3, point * 3 + 3);
      let radius = 0;

      while (
        radius < 5 &&
        vaporDeficit(state, x, y + radius, z) > field.saturationDeficit
      ) {
        radius += 0.01;
      }

      return radius;
    };

    const rolled = Math.round(
      (2 * field.tipRollupMeters) / field.trailSpacingMeters,
    );

    expect(field.tipRollupMeters).toBeGreaterThan(0.5 * airframe.spanMeters);
    expect(width(0)).toBeGreaterThan(0);
    expect(width(0)).toBeLessThan(0.7 * width(rolled));
  });

  it("trails them further in moister air", () => {
    const moister = { ...humid, relativeHumidity: 0.97 };

    expect(
      stateOf(pulling(170, 6, moister), moister).field.tipReachMeters,
    ).toBeGreaterThan(stateOf(pulling(170, 6)).field.tipReachMeters);
  });
});

describe("vaporState's cone", () => {
  it("only makes the cone near the speed of sound, and a little past it", () => {
    const sound = moistAir(0, 0.9, 10).soundMetersPerSecond;
    const at = (mach: number) => stateOf(pulling(mach * sound, 1)).field;

    const slow = at(0.6);
    const subcritical = at(0.9);
    const transonic = at(0.99);

    expect(transonic.coneBoundMeters).toBeGreaterThan(
      Math.max(slow.coneBoundMeters * 3, airframe.fuselageRadiusMeters * 2),
    );
    // Short of the body's critical Mach number there's no pocket to fill
    expect(subcritical.coneBoundMeters).toBeLessThan(
      transonic.coneBoundMeters / 2,
    );

    // Just supersonic, it holds on round the aft body, its shock at the tail
    const supersonic = at(1.05);

    expect(supersonic.coneBoundMeters).toBeGreaterThan(0);
    expect(supersonic.coneShock).toBeGreaterThan(transonic.coneShock);

    // And a few hundredths on it's gone
    expect(at(1.15).coneBoundMeters).toBe(0);
    expect(at(1.8).coneBoundMeters).toBe(0);
  });

  it("swells the cone smoothly through the critical Mach number", () => {
    const sound = moistAir(0, 0.9, 10).soundMetersPerSecond;
    let last: number | undefined;

    for (let mach = 0.9; mach <= 1.0; mach += 0.002) {
      const { coneStrength } = stateOf(pulling(mach * sound, 1)).field;

      if (last !== undefined) {
        expect(Math.abs(coneStrength - last)).toBeLessThan(0.005);
      }
      last = coneStrength;
    }
  });
});

describe("vaporState's edge vortex", () => {
  it("bounds the leading edge's vortex closely enough to test a ray", () => {
    const state = stateOf(pulling(250, 7));
    const { field, edgeLine: edge } = state;
    const end = edge.stretches.at(-1)?.to ?? [0, 0, 0];
    const last = [
      end[0] + edge.runOnMeters,
      end[1] + (edge.runOnMeters * field.sinAlpha) / field.cosAlpha,
      end[2],
    ];
    const tubes = [
      ...edge.stretches,
      { from: end, to: last, radiusMeters: edge.runOnRadiusMeters },
    ];
    const fogged = roundWing.filter(
      ([x, y, z]) =>
        x < end[0] + field.edgeLengthMeters * 0.6 &&
        edgeDeficit(state, x, y, z) > field.saturationDeficit,
    );
    const outside = fogged.map(([x, y, z]) =>
      Math.min(
        ...tubes.map(
          ({ from, to, radiusMeters }) =>
            offLine([x, y, Math.abs(z)], from, to) - radiusMeters,
        ),
      ),
    );

    expect(edge.stretches).toHaveLength(3);
    expect(fogged.length).toBeGreaterThan(20);
    expect(Math.max(...outside)).toBeLessThanOrEqual(0);
  });
});

describe("vaporState's bounds", () => {
  it("fits every part inside its bounds", () => {
    const state = stateOf(pulling(300, 6));
    const { min, max } = state.bounds;

    // A point well outside the box fogs nothing
    const outside = vaporDeficit(state, max[0] + 5, max[1] + 5, max[2] + 5);

    expect(outside).toBeLessThan(state.field.saturationDeficit);
    expect(min[0]).toBeLessThan(max[0]);
  });

  it("bounds the wing's fog closely enough to test a ray", () => {
    const state = stateOf(pulling(250, 7));
    const { min, max } = state.wingBox;
    const fogged = roundWing.filter(
      ([x, y, z]) =>
        wingDeficit(state, x, y, z) > state.field.saturationDeficit,
    );
    const outside = fogged.flatMap((point) =>
      point.map((value, axis) =>
        Math.max(min[axis] - value, value - max[axis]),
      ),
    );

    expect(fogged.length).toBeGreaterThan(20);
    expect(outside.every((metres) => metres <= 0)).toBe(true);
  });

  it("is the same on both wings", () => {
    const state = stateOf(pulling(250, 6));

    for (const [x, y, z] of [
      [0, 0.5, 3],
      [6, 1, 6.5],
      [20, 2, 5],
    ]) {
      expect(vaporDeficit(state, x, y, z)).toBeCloseTo(
        vaporDeficit(state, x, y, -z),
        10,
      );
    }
  });
});

describe("a roll or a sideslip", () => {
  /**
   * The deficit just behind each tip, a few metres down its trail.
   * @param flight The flight
   * @returns The +z side's and the -z side's
   */
  const behindTips = (flight: VaporFlight) => {
    const state = stateOf(flight);
    const at = (points: Float32Array) =>
      vaporDeficit(state, points[3 * 6], points[3 * 6 + 1], points[3 * 6 + 2]);

    return [at(state.trails.positive), at(state.trails.negative)];
  };

  it("loads the downgoing wing in a roll", () => {
    const [positive, negative] = behindTips({
      ...pulling(170, 6),
      rollRateRadiansPerSecond: 3,
    });

    expect(positive).toBeGreaterThan(negative * 1.2);
  });

  it("loads the windward wing in a sideslip, and blows the trails downwind", () => {
    const flight = { ...pulling(170, 6), sideslipRadians: 0.08 };
    const [positive, negative] = behindTips(flight);

    expect(positive).toBeGreaterThan(negative);

    const { trails } = stateOf(flight);
    const last = (trails.positive.length / 3 - 1) * 3;

    expect(trails.positive[last + 2]).toBeLessThan(trails.positive[2] - 1);
  });

  it("is symmetric without either", () => {
    const [positive, negative] = behindTips(pulling(170, 6));

    expect(positive).toBeCloseTo(negative, 8);
  });
});

describe("a second lifting surface", () => {
  /**
   * The default airframe with a second surface of a given kind.
   * @param kind Canard or tailplane
   * @returns The wing, with it
   */
  const withSecond = (kind: "canard" | "tail"): WingShape => ({
    ...trapezoidShape(airframe),
    secondary: {
      kind,
      semispanMeters: 2.8,
      tipLeadingMeters: kind === "canard" ? -6 : 7,
      tipChordMeters: 0.9,
      tipHeightMeters: 0.4,
      areaSquareMeters: 7,
    },
  });

  const stateWith = (kind: "canard" | "tail") =>
    stateOf(pulling(150, 7), humid, withSecond(kind)).field;

  it("trails a canard's tips in a hard pull", () => {
    const field = stateWith("canard");

    expect(field.secondCirculation).toBeGreaterThan(0);
    expect(field.secondReachMeters).toBeGreaterThan(5);
  });

  it("takes the canard's lift off the wing", () => {
    expect(stateWith("canard").tipCirculation).toBeLessThan(
      stateOf(pulling(150, 7)).field.tipCirculation,
    );
  });

  it("loads a tailplane far more lightly than a canard", () => {
    expect(stateWith("tail").secondCirculation).toBeLessThan(
      stateWith("canard").secondCirculation / 4,
    );
  });
});

/**
 * The deficit just above the wing's surface, along one chord.
 * @param state The field and the wing's tables
 * @param span How far out
 * @returns The deficit at fifty stations, leading to trailing edge
 */
const alongChord = (state: VaporGeometry, span: number) => {
  const station = shapeStation(state.shape, span);

  return Array.from({ length: 50 }, (_unused, i) => {
    const xi = (i + 0.5) / 50;

    return wingDeficit(
      state,
      station.leadingMeters + xi * station.chordMeters,
      station.midMeters +
        2 * station.thickness * station.chordMeters * xi * (1 - xi) +
        0.01,
      span,
    );
  });
};

/**
 * The most suction lost over a few stations, aft of the leading edge's own
 * peak, as a share of the strongest along the chord.
 * @param deficits The deficits along the chord
 * @param stations Over how many fiftieths of the chord
 * @returns The share
 */
const sharpestDrop = (deficits: number[], stations = 1) =>
  Math.max(
    ...deficits
      .slice(10 + stations - 1)
      .map(
        (deficit, i) =>
          (deficits[i + 10 - 1] - deficit) / Math.max(...deficits),
      ),
  );

describe("wingDeficit's shock", () => {
  it("ends in a shock once the flow over it goes supersonic", () => {
    const sound = moistAir(0, 0.9, 10).soundMetersPerSecond;
    const state = stateOf(pulling(0.97 * sound, 5));

    // A quarter of the suction gone within one evaporation length behind
    // the shock: a few tenths of a metre on this chord
    expect(sharpestDrop(alongChord(state, 3), 8)).toBeGreaterThan(0.25);
  });

  it("lets bigger droplets linger longer behind the shock", () => {
    const sound = moistAir(0, 0.9, 10).soundMetersPerSecond;
    const flight = pulling(0.97 * sound, 5);

    const droplets = (dropletRadiusMeters: number) =>
      vaporState({
        airframe,
        flight,
        air: humid,
        look: { ...look, dropletRadiusMeters },
      });
    const fine = droplets(1e-6);
    const coarse = droplets(3e-6);

    expect(coarse.field.evaporationMeters).toBeCloseTo(
      fine.field.evaporationMeters * 9,
      6,
    );
    expect(sharpestDrop(alongChord(coarse, 3), 2)).toBeLessThan(
      sharpestDrop(alongChord(fine, 3), 2),
    );
  });
});

describe("wingDeficit", () => {
  it("recovers smoothly at low speed", () => {
    const state = stateOf(pulling(120, 3));

    expect(sharpestDrop(alongChord(state, 3))).toBeLessThan(0.08);
  });

  it("is nothing under the wing", () => {
    const state = stateOf(pulling(250, 6));
    const station = shapeStation(state.shape, 3);

    expect(
      wingDeficit(state, station.leadingMeters + 1, station.midMeters - 0.5, 3),
    ).toBe(0);
  });
});

describe("conePocket", () => {
  it("builds from nothing to the shock", () => {
    expect(conePocket(0.2, 0.9)).toBe(0);
    expect(conePocket(0.7, 0.9)).toBeGreaterThan(conePocket(0.6, 0.9));
    expect(conePocket(0.9, 0.9)).toBe(1);
  });
});
