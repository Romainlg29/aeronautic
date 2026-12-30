import { type AirflowPart, Flight } from "@aeronautic/core";
import { describe, expect, it } from "vitest";
import {
  airflowNoise,
  createAirflowNoise,
  type AirflowDirection,
} from "../src/airflow/airflowNoise";
import {
  AIRFLOW_VOICES,
  airflowSources,
  type AirflowVoiceName,
} from "../src/airflow/airflowSources";

const BELOW = { aheadCosine: 0, upCosine: -1, sideCosine: 0 };
const BESIDE = { aheadCosine: 0, upCosine: 0, sideCosine: 1 };
const AHEAD = { aheadCosine: 0.8, upCosine: -0.6, sideCosine: 0 };
const BEHIND = { ...AHEAD, aheadCosine: -0.8 };

const WHEELS: AirflowPart = { kind: "wheels", count: 2, diameterMeters: 0.65 };
const LEG: AirflowPart = { kind: "leg", lengthMeters: 2.6, wheelMeters: 0.65 };
const BAY: AirflowPart = {
  kind: "opening",
  lengthMeters: 6,
  widthMeters: 0.9,
  depthMeters: 0.8,
  with: "bay open",
};
const surface = (leanRadians: number): AirflowPart => ({
  kind: "surface",
  areaSquareMeters: 28,
  chordMeters: 3.3,
  leanRadians,
});
const flaps = (throwRadians: number): AirflowPart => ({
  kind: "flaps",
  areaSquareMeters: 3,
  chordMeters: 0.65,
  throwRadians,
});

/** What parts sound like a metre away, a level and a pitch by voice */
const hear = (
  parts: readonly AirflowPart[],
  {
    speed = 100,
    direction = BELOW,
    amount = 1,
    isClean = false,
  }: {
    speed?: number;
    direction?: AirflowDirection;
    amount?: number;
    isClean?: boolean;
  } = {},
) => {
  const sources = airflowSources(parts, isClean);

  for (const source of sources) source.amount = amount;

  const { values } = new Flight({ airspeedMetersPerSecond: speed });
  const noise = airflowNoise(sources, values, direction, createAirflowNoise());
  const at = (voice: AirflowVoiceName) => AIRFLOW_VOICES.indexOf(voice);

  return {
    sources,
    decibels: (voice: AirflowVoiceName) =>
      10 * Math.log10(noise.powers[at(voice)]),
    hertz: (voice: AirflowVoiceName) => noise.hertz[at(voice)],
  };
};

describe("airflowNoise", () => {
  // Worked out apart from the code, from ANOPP's formulas and CR-2714's
  it.each([
    ["edge", surface(0), BELOW, 114.4],
    ["flaps", flaps(0.35), BELOW, 118.2],
    ["wheels", WHEELS, BELOW, 121.5],
    ["leg", LEG, BESIDE, 125.5],
    ["opening", BAY, BELOW, 125.8],
    ["howl", BAY, BELOW, 117.1],
  ] as const)(
    "has the published level of the %s",
    (voice, part, way, level) => {
      expect(hear([part], { direction: way }).decibels(voice)).toBeCloseTo(
        level,
        0,
      );
    },
  );

  it("grows by the sixth power of the speed, and the wing's by the fifth", () => {
    const grown = (voice: AirflowVoiceName, part: AirflowPart) =>
      hear([part], { speed: 100 }).decibels(voice) -
      hear([part], { speed: 50 }).decibels(voice);

    // The boundary layer thins as it goes faster, and the air is moving
    expect(grown("wheels", WHEELS)).toBeGreaterThan(17.8);
    expect(grown("wheels", WHEELS)).toBeLessThan(18.1);
    expect(grown("edge", surface(0))).toBeGreaterThan(14.2);
    expect(grown("edge", surface(0))).toBeLessThan(15.1);
  });

  it("is heard where each part faces", () => {
    const upright = surface(Math.PI / 2);

    expect(hear([surface(0)], { direction: BESIDE }).decibels("edge")).toBe(
      -Infinity,
    );
    expect(hear([upright], { direction: BESIDE }).decibels("edge")).toBeCloseTo(
      hear([surface(0)]).decibels("edge"),
    );
    expect(hear([LEG]).decibels("leg")).toBe(-Infinity);
  });

  it("is louder ahead of the wing than behind it", () => {
    expect(
      hear([surface(0)], { direction: AHEAD }).decibels("edge"),
    ).toBeGreaterThan(
      hear([surface(0)], { direction: BEHIND }).decibels("edge") + 6,
    );
  });
});

describe("airflowNoise, as it flies", () => {
  it("is nothing standing, and stays a number at any speed or way", () => {
    expect(hear([WHEELS], { speed: 0 }).decibels("wheels")).toBe(-Infinity);

    const direction = { aheadCosine: 1, upCosine: 0, sideCosine: 0 };

    for (const speed of [2, 340, 900]) {
      const heard = hear([surface(0), WHEELS, LEG, BAY], { speed, direction });

      expect(heard.decibels("edge")).not.toBeNaN();
      expect(heard.decibels("howl")).toBeLessThan(200);
    }
  });

  it("is as loud as what is out", () => {
    const whole = hear([WHEELS]).decibels("wheels");

    expect(hear([WHEELS], { amount: 0 }).decibels("wheels")).toBe(-Infinity);
    expect(
      whole - hear([WHEELS], { amount: 0.5 }).decibels("wheels"),
    ).toBeCloseTo(3, 1);
    expect(hear([flaps(0.6)], { amount: 0.5 }).decibels("flaps")).toBeCloseTo(
      hear([flaps(0.3)]).decibels("flaps"),
      6,
    );
  });

  it("is higher from what is smaller or faster", () => {
    const small = { ...WHEELS, diameterMeters: 0.325 };
    const pitch = hear([WHEELS]).hertz("wheels");

    expect(hear([small]).hertz("wheels")).toBeCloseTo(2 * pitch, 6);
    expect(hear([WHEELS], { speed: 200 }).hertz("wheels")).toBeCloseTo(
      2 * pitch,
      6,
    );
  });

  it("is 8 dB fainter from a wing as clean as a glider's", () => {
    expect(
      hear([surface(0)]).decibels("edge") -
        hear([surface(0)], { isClean: true }).decibels("edge"),
    ).toBeCloseTo(8, 1);
  });
});

describe("airflowSources", () => {
  it("makes one of parts of a kind that come together", () => {
    const wheels = { ...WHEELS, with: "gear" };
    const one = hear([wheels]);
    const three = hear([wheels, wheels, wheels]);

    expect(three.sources).toHaveLength(1);
    expect(three.decibels("wheels") - one.decibels("wheels")).toBeCloseTo(
      10 * Math.log10(3),
      6,
    );
    expect(three.hertz("wheels")).toBeCloseTo(one.hertz("wheels"), 6);
    expect(hear([WHEELS, wheels]).sources).toHaveLength(2);
  });

  it("howls from a deep bay, and not from a shallow one or a gear's well", () => {
    const howl = (part: AirflowPart) => hear([part]).decibels("howl");

    expect(howl(BAY)).toBeGreaterThan(100);
    expect(howl({ ...BAY, depthMeters: 0.4 })).toBe(-Infinity);
    expect(howl({ ...BAY, with: "gear" })).toBe(-Infinity);
  });
});
