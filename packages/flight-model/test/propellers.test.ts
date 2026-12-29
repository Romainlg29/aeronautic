import { describe, expect, it } from "vitest";
import type { AircraftOptions, PropellerInput } from "../src/aircraftOptions";
import { FlightModel } from "../src/FlightModel";
import type { Placed } from "../src/placed";
import { bladesOf, fly, whereabouts } from "./fixtures/fly";
import { lightAircraft } from "./fixtures/lightAircraft";

const RATED = 251;
const ENGINE: PropellerInput = {
  at: [0, -0.1, -2.4],
  radiusMeters: 1.04,
  blades: 2,
  maxPowerWatts: 172_000,
  rotorSpeedRadiansPerSecond: RATED,
};

const start = (placed: Placed, options: Partial<AircraftOptions> = {}) => {
  const simulation = new FlightModel({
    aircraft: lightAircraft(options),
    groundY: 0,
  });

  simulation.place(placed);

  return simulation;
};

const PARKED: Placed = { isOnGround: true };

const withEngine = (change: Partial<PropellerInput>) => ({
  propellers: [{ ...ENGINE, ...change }],
});

describe("an aircraft behind a propeller", () => {
  it("pulls hard standing still, and less the faster it goes", () => {
    const parked = start(PARKED);

    fly(parked, 6, { throttle: 1, brake: 1 });

    const standing = bladesOf(parked);
    const flying = start({ position: [0, 500, 0], throttle: 1 });

    fly(flying, 2, { throttle: 1 });

    // The most the power could, by momentum, and a figure of merit under it
    const swept = Math.PI * ENGINE.radiusMeters ** 2;
    const most = Math.cbrt(2 * 1.225 * swept * ENGINE.maxPowerWatts ** 2);

    expect(standing.thrustNewtons / most).toBeGreaterThan(0.55);
    expect(standing.thrustNewtons / most).toBeLessThan(0.8);
    expect(bladesOf(flying).thrustNewtons).toBeLessThan(
      0.8 * standing.thrustNewtons,
    );
  });

  it("never pulls more than its power allows", () => {
    const simulation = start({ position: [0, 500, 0], throttle: 1 });

    fly(simulation, 10, { throttle: 1 });

    const { thrustNewtons, shaftPowerWatts } = bladesOf(simulation);
    const useful = thrustNewtons * simulation.read("airspeed");

    expect(shaftPowerWatts).toBeLessThan(1.05 * ENGINE.maxPowerWatts);
    expect(useful / shaftPowerWatts).toBeGreaterThan(0.7);
    expect(useful / shaftPowerWatts).toBeLessThan(0.92);
  });

  it("is held at its speed by the governor, which coarsens the blades", () => {
    const simulation = start({
      position: [0, 1000, 0],
      airspeedMetersPerSecond: 45,
      throttle: 1,
    });

    fly(simulation, 5, { throttle: 1 });

    const slow = bladesOf(simulation);

    simulation.place({
      position: [0, 1000, 0],
      airspeedMetersPerSecond: 80,
      throttle: 1,
    });
    fly(simulation, 5, { throttle: 1 });

    const fast = bladesOf(simulation);

    expect(slow.rotorSpeedRadiansPerSecond / RATED).toBeCloseTo(1, 1);
    expect(fast.rotorSpeedRadiansPerSecond / RATED).toBeCloseTo(1, 1);
    expect(fast.bladePitchRadians).toBeGreaterThan(
      slow.bladePitchRadians + 0.05,
    );
  });
});

describe("an aircraft and its propeller's engine", () => {
  it("turns slower with fixed blades, and speeds up with the aircraft", () => {
    const simulation = start(PARKED, withEngine({ bladePitchRadians: 0.33 }));

    fly(simulation, 6, { throttle: 1, brake: 1 });

    const standing = bladesOf(simulation).rotorSpeedRadiansPerSecond;

    simulation.place({
      position: [0, 500, 0],
      airspeedMetersPerSecond: 60,
      throttle: 1,
    });
    fly(simulation, 5, { throttle: 1 });

    const flying = bladesOf(simulation);

    expect(standing).toBeLessThan(0.97 * RATED);
    expect(flying.rotorSpeedRadiansPerSecond).toBeGreaterThan(1.05 * standing);
    expect(flying.bladePitchRadians).toBeCloseTo(0.33, 6);
  });
  it("takes off down a runway, and climbs", () => {
    const simulation = start(PARKED);

    fly(simulation, 14, { throttle: 1 });

    expect(simulation.read("airspeed")).toBeGreaterThan(30);

    fly(simulation, 14, { throttle: 1, pitch: 0.35 });

    expect(whereabouts(simulation).position.y).toBeGreaterThan(20);
  });

  it("drags, and turns in the wind, once its engine has no fuel", () => {
    const simulation = start(
      { position: [0, 2000, 0], fuelKilograms: 0, throttle: 1 },
      { fuelKilograms: 200 },
    );

    fly(simulation, 6, { throttle: 1 });

    const dead = bladesOf(simulation);

    expect(dead.thrustNewtons).toBeLessThan(0);
    expect(dead.rotorSpeedRadiansPerSecond).toBeGreaterThan(20);
  });

  it("burns what a piston engine does for its power", () => {
    const simulation = start(
      { position: [0, 500, 0], throttle: 1 },
      { fuelKilograms: 200 },
    );

    fly(simulation, 5, { throttle: 1 });

    // 230 hp burn about 45 to 60 litres of petrol an hour, 0.72 kg each
    const litresAnHour = (simulation.read("fuelFlow") * 3600) / 0.72;

    expect(litresAnHour).toBeGreaterThan(45);
    expect(litresAnHour).toBeLessThan(80);
  });
});

describe("an aircraft and its engine's power", () => {
  it("loses power with height, unless its engine is blown", () => {
    const place = { position: [0, 5000, 0], throttle: 1 } satisfies Placed;
    const plain = start(place);
    const blown = start(place, withEngine({ ratedAltitudeMeters: 6000 }));

    for (const simulation of [plain, blown]) {
      fly(simulation, 5, { throttle: 1 });
    }

    const share = bladesOf(plain).shaftPowerWatts / ENGINE.maxPowerWatts;

    // Gagg and Ferrar: 0.54 of it at 5000 m
    expect(share).toBeGreaterThan(0.48);
    expect(share).toBeLessThan(0.6);
    expect(bladesOf(blown).shaftPowerWatts).toBeGreaterThan(
      0.9 * ENGINE.maxPowerWatts,
    );
  });

  it("is rolled against its propeller, the other way for the other hand", () => {
    const rolled = (turns: "left" | "right") => {
      const simulation = start(
        { position: [0, 1000, 0], airspeedMetersPerSecond: 40, throttle: 1 },
        { ...withEngine({ turns }), control: "direct" },
      );

      fly(simulation, 1, { throttle: 1 });

      return whereabouts(simulation).bank;
    };

    expect(rolled("right")).toBeLessThan(-0.3);
    expect(rolled("left")).toBeCloseTo(-rolled("right"), 1);
  });
});
