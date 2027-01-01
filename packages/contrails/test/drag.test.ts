import { moistAir } from "@aeronautic/core";
import { describe, expect, it } from "vitest";
import { Contrails, type DragTable } from "../src";
import { readDrag } from "../src/dragTable";
import { runEngines } from "../src/engines";
import { defaultContrailAirframe, defaultContrailFlight } from "../src/types";

/** 1 m² of drag, and more with the lift, up to 60 m² of it. Twice that fast */
const TABLE: DragTable = {
  machs: [0, 1],
  anglesOfAttackRadians: [-0.2, -0.1, 0, 0.1, 0.2, 0.3],
  liftSquareMeters: [-60, -30, 0, 30, 60, 40, -60, -30, 0, 30, 60, 40],
  dragSquareMeters: [9, 3, 1, 3, 9, 20, 18, 6, 2, 6, 18, 40],
};

const AIR = moistAir(10_000, 0.5, 0);

const thrustAt = (loadFactor: number, drag: DragTable | null) =>
  runEngines(
    { ...defaultContrailAirframe(), dryThrustNewtons: 1e6, drag },
    { ...defaultContrailFlight(), loadFactor },
    AIR,
  ).thrustNewtons;

describe("readDrag", () => {
  it("is the drag of the angle that lifts so much", () => {
    expect(readDrag(TABLE, 0, 0)).toBe(1);
    expect(readDrag(TABLE, 15, 0)).toBeCloseTo(2, 9);
    expect(readDrag(TABLE, 45, 0)).toBeCloseTo(6, 9);
    expect(readDrag(TABLE, 45, 0.5)).toBeCloseTo(9, 9);
  });

  it("is the same pushed as pulled", () => {
    expect(readDrag(TABLE, -45, 0)).toBeCloseTo(readDrag(TABLE, 45, 0), 9);
  });

  it("holds the drag of the most it lifts, either way and past any speed", () => {
    expect(readDrag(TABLE, 500, 0)).toBe(9);
    expect(readDrag(TABLE, -500, 0)).toBe(9);
    expect(readDrag(TABLE, 500, 9)).toBe(18);
  });

  it("finds a cambered wing's lift under level", () => {
    const cambered = {
      ...TABLE,
      machs: [0, 1],
      liftSquareMeters: [-50, -20, 10, 40, 70, 50, -50, -20, 10, 40, 70, 50],
    };

    // Two thirds of the way from no angle to the one below
    expect(readDrag(cambered, -10, 0)).toBeCloseTo(1 + (2 * 2) / 3, 9);
  });
});

describe("the engines' thrust", () => {
  it("is the captured drag at that speed, load and height", () => {
    const { airspeedMetersPerSecond: speed } = defaultContrailFlight();
    const pressure = (AIR.densityKilogramsPerCubicMeter * speed ** 2) / 2;
    const area = (20_000 * 9.80665 * 2) / pressure;
    const mach = speed / AIR.soundMetersPerSecond;

    expect(thrustAt(2, TABLE)).toBeCloseTo(
      pressure * readDrag(TABLE, area, mach),
      6,
    );
  });

  it("is a number standing still, and with no load", () => {
    const flight = { ...defaultContrailFlight(), airspeedMetersPerSecond: 0 };
    const airframe = { ...defaultContrailAirframe(), drag: TABLE };

    expect(runEngines(airframe, flight, AIR).thrustNewtons).toBeGreaterThan(0);
    expect(thrustAt(0, TABLE)).toBeGreaterThan(0);
  });

  it("sets the fuel the trail is laid with, and goes back without it", () => {
    const flown = { loadFactor: 2 };
    const estimated = new Contrails(flown).state.fuelPerMeterKilograms;
    const contrails = new Contrails({ ...flown, drag: TABLE });

    expect(contrails.state.fuelPerMeterKilograms).not.toBe(estimated);

    contrails.setSettings(flown);
    expect(contrails.state.fuelPerMeterKilograms).toBe(estimated);
  });
});
