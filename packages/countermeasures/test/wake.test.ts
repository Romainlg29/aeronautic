import { wake } from "@aeronautic/core";
import { PerspectiveCamera, Vector3 } from "three";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Countermeasures } from "../src/Countermeasures";
import type { CountermeasuresOptions } from "../src/countermeasuresOptions";
import { carry, sectionAt, type WakeSection } from "../src/wake";

/** A fighter's, flying along -z at 250 m/s, low down. */
const sectionOf = (loadFactor = 1, originZ = 0): WakeSection => ({
  origin: new Vector3(0, 0, originZ),
  forward: new Vector3(0, 0, -1),
  up: new Vector3(0, 1, 0),
  span: new Vector3(1, 0, 0),
  wake: wake(
    {
      massKilograms: 20_000,
      loadFactor,
      spanMeters: 14,
      airspeedMetersPerSecond: 250,
    },
    {
      densityKilogramsPerCubicMeter: 1.1,
      buoyancyRadiansPerSecond: 0.01,
      dissipationSquareMetersPerCubicSecond: 1e-3,
    },
  ),
  coreSquareMeters: 0.14 ** 2 / 1.25643,
  bornSeconds: 0,
  next: null,
});

const carried = (
  section: WakeSection,
  at: Vector3,
  seconds: number,
  { sigmaMeters = 0, framesPerSecond = 60 } = {},
) => {
  const point = at.clone();

  for (let frame = 0; frame < seconds * framesPerSecond; frame++) {
    carry(section, point, {
      ageSeconds: frame / framesPerSecond,
      deltaSeconds: 1 / framesPerSecond,
      sigmaMeters,
    });
  }

  return point;
};

describe("the wake", () => {
  it("throws the air between its vortices down, 2Γ / π b₀ in the middle", () => {
    const section = sectionOf();
    const { circulationSquareMetersPerSecond: circulation, spacingMeters } =
      section.wake;
    const middle = carried(section, new Vector3(), 1 / 60);

    expect(middle.y * 60).toBeCloseTo(
      (-2 * circulation) / (Math.PI * spacingMeters),
      1,
    );
    expect(middle.x).toBeCloseTo(0, 12);
  });

  it("throws the air outside them up, and all of it the other way pushed", () => {
    expect(carried(sectionOf(), new Vector3(9, 0, 0), 0.1).y).toBeGreaterThan(
      0,
    );
    expect(carried(sectionOf(-1), new Vector3(), 0.1).y).toBeGreaterThan(0);
  });
});

describe("what the wake carries", () => {
  it("goes down with the vortex it is in, and is never flung out", () => {
    const section = sectionOf(9);
    const half = section.wake.spacingMeters / 2;
    const seconds = section.wake.lifetimeSeconds * 0.9;
    const at = carried(section, new Vector3(half + 0.5, 0, 0), seconds, {
      sigmaMeters: 0.5,
    });
    const sunk =
      (section.wake.descentMetersPerSecond / 0.01) * Math.sin(0.01 * seconds);

    expect(sunk).toBeGreaterThan(20);
    expect(Math.hypot(at.x - half, at.y + sunk)).toBeLessThan(1);
  });

  it("goes as far at 30 frames a second as at 3000", () => {
    const at = new Vector3(1, -0.6, 0);
    const slow = carried(sectionOf(7), at, 2, { framesPerSecond: 30 });
    const fine = carried(sectionOf(7), at, 2, { framesPerSecond: 3000 });

    expect(at.distanceTo(fine)).toBeGreaterThan(5);
    expect(slow.distanceTo(fine)).toBeLessThan(1);
  });

  it("goes, for a wide cloud, as the mean of the air over it", () => {
    const section = sectionOf();
    const half = section.wake.spacingMeters / 2;
    const at = new Vector3(half + 0.5, 0, 0);
    const near = carried(section, at, 1 / 60).y;
    const wide = carried(section, at, 1 / 60, { sigmaMeters: 2 }).y;

    expect(near).toBeGreaterThan(0);
    expect(Math.abs(wide)).toBeLessThan(near / 10);
  });

  it("goes nowhere once the pair has broken up", () => {
    const section = sectionOf(9);
    const at = new Vector3();

    carry(section, at, {
      ageSeconds: section.wake.lifetimeSeconds * 5,
      deltaSeconds: 1,
      sigmaMeters: 0,
    });
    expect(at.length()).toBe(0);
  });

  it("finds the section it is flying through", () => {
    const first = sectionOf(1, 0);
    const second = sectionOf(1, -10);
    const third = sectionOf(1, -20);

    first.next = second;
    second.next = third;

    expect(sectionAt(first, new Vector3(0, 0, -5))).toBe(first);
    expect(sectionAt(first, new Vector3(0, 0, -15))).toBe(second);
    expect(sectionAt(second, new Vector3(0, 0, -99))).toBe(third);
  });
});

let nowMilliseconds = 0;
let frame = 0;

const camera = new PerspectiveCamera();
const renderer = {
  getDrawingBufferSize: (target: { set: (x: number, y: number) => void }) =>
    target.set(800, 800),
};

/** Let one go, and fly on: where it is from the aircraft. */
const dropAt = (
  options: CountermeasuresOptions,
  payload: "flare" | "chaff",
  seconds: number,
) => {
  const countermeasures = new Countermeasures({
    dispensers: [{ at: [0, 0, 5] }],
    ...options,
  });
  const step = (deltaSeconds: number) => {
    nowMilliseconds += deltaSeconds * 1000;
    vi.spyOn(performance, "now").mockReturnValue(nowMilliseconds);
    countermeasures.group.updateMatrixWorld();
    countermeasures.glare.onBeforeRender(
      { ...renderer, info: { frame: frame++ } } as never,
      { fog: null } as never,
      camera,
      null as never,
      null as never,
      null as never,
    );
  };

  step(0);
  countermeasures.release(0, payload);

  for (let index = 0; index < seconds * 60; index++) step(1 / 60);

  return payload === "chaff"
    ? countermeasures._clouds[0].position
    : countermeasures._burning[0].position;
};

/** How far it is above the aircraft. */
const drop = (...dropped: Parameters<typeof dropAt>) => dropAt(...dropped).y;

afterEach(() => {
  vi.restoreAllMocks();
});

describe("Countermeasures in the wake", () => {
  it("carries chaff down, further from a hard pull or a heavy aircraft", () => {
    const light = drop({ massKilograms: 10_000 }, "chaff", 2);
    const heavy = drop({ massKilograms: 20_000 }, "chaff", 2);
    const pulling = drop({ loadFactor: 7 }, "chaff", 2);

    expect(drop({ massKilograms: 0 }, "chaff", 2)).toBeCloseTo(0, 9);
    expect(light).toBeLessThan(-1);
    expect(heavy).toBeLessThan(light);
    expect(pulling).toBeLessThan(heavy);
  });

  it("carries it less far behind a wider wing", () => {
    expect(drop({ spanMeters: 28 }, "chaff", 2)).toBeGreaterThan(
      drop({ spanMeters: 14 }, "chaff", 2),
    );
  });

  it("follows the lift of a banked aircraft", () => {
    const { x, y } = dropAt({ frame: { up: [1, 0, 0] } }, "chaff", 2);

    expect(x).toBeLessThan(-3);
    expect(Math.abs(y)).toBeLessThan(0.5);
  });

  it("drags a flare down with it", () => {
    const still = drop({ massKilograms: 0 }, "flare", 1);

    expect(drop({ loadFactor: 7 }, "flare", 1)).toBeLessThan(still - 1);
  });

  it("leaves none when hovering", () => {
    const options = { airspeedMetersPerSecond: 0 };

    expect(drop(options, "chaff", 1)).toBeCloseTo(0, 9);
    expect(
      drop({ ...options, massKilograms: 0 }, "flare", 1) -
        drop(options, "flare", 1),
    ).toBeCloseTo(0, 9);
  });
});
