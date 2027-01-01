import { describe, expect, it } from "vitest";
import { FlightModel } from "../src/FlightModel";
import type { Placed } from "../src/placed";
import type { HelicopterOptions } from "../src/helicopterOptions";
import { bladesOf, fly, whereabouts } from "./fixtures/fly";
import { helicopter } from "./fixtures/helicopter";

const ROTOR_SPEED = 27;
const WEIGHT = 7500 * 9.80665;

/** Where its lever holds it over one spot */
const HOVER = 0.51;

const HIGH: Placed = { position: [0, 300, 0] };

const start = (
  placed: Placed = HIGH,
  options: Partial<HelicopterOptions> = {},
) => {
  const simulation = new FlightModel({
    aircraft: helicopter(options),
    groundY: 0,
  });

  simulation.place(placed);

  return simulation;
};

describe("a helicopter over one spot", () => {
  it("hovers hands off, near where it was, level but for the tail's push", () => {
    const simulation = start();

    fly(simulation, 20, { throttle: HOVER });

    const { position, bank, pitch, heading } = whereabouts(simulation);

    expect(Math.hypot(position.x, position.z)).toBeLessThan(5);
    expect(Math.abs(simulation.read("airspeed"))).toBeLessThan(2);
    expect(Math.abs(heading)).toBeLessThan(2);
    expect(Math.abs(pitch)).toBeLessThan(5);
    // Its tail rotor pushes it to the right: it leans left against it
    expect(bank).toBeLessThan(-0.5);
    expect(bank).toBeGreaterThan(-5);
  });

  it("takes the power to hover that a UH-60 does", () => {
    const simulation = start();

    fly(simulation, 15, { throttle: HOVER });

    const power =
      bladesOf(simulation, 0).shaftPowerWatts +
      bladesOf(simulation, 1).shaftPowerWatts;

    // Momentum's own, over a figure of merit of 0.7 to 0.8, and the tail's
    const ideal = WEIGHT ** 1.5 / Math.sqrt(2 * 1.19 * Math.PI * 8.18 ** 2);

    expect(power / ideal).toBeGreaterThan(1.2);
    expect(power / ideal).toBeLessThan(1.65);
  });

  it("climbs and comes down by the lever", () => {
    const climbing = start();
    const sinking = start();

    fly(climbing, 10, { throttle: HOVER + 0.1 });
    fly(sinking, 10, { throttle: HOVER - 0.05 });

    expect(whereabouts(climbing).position.y).toBeGreaterThan(330);
    expect(whereabouts(sinking).position.y).toBeLessThan(290);
  });

  it("turns over one spot by the pedals, as fast as they ask", () => {
    const simulation = start();

    fly(simulation, 3, { throttle: HOVER });
    fly(simulation, 3, { yaw: 0.5 });

    // Half of 0.8 rad/s for 3 s, less what it takes to start
    const { heading } = whereabouts(simulation);

    expect(heading).toBeGreaterThan(50);
    expect(heading).toBeLessThan(75);
  });

  it("mirrors with a rotor that turns the other way", () => {
    const simulation = start(undefined, {
      rotor: {
        at: [0, 2.1, -0.2],
        radiusMeters: 8.18,
        blades: 4,
        chordMeters: 0.53,
        twistRadians: 0.31,
        rotorSpeedRadiansPerSecond: ROTOR_SPEED,
        turns: "right",
      },
    });

    fly(simulation, 15, { throttle: HOVER });

    expect(whereabouts(simulation).bank).toBeGreaterThan(0.5);
  });
});

describe("a helicopter flying off", () => {
  it("flies off nose down, and turns as it banks", () => {
    const simulation = start();

    fly(simulation, 15, { throttle: 0.55, pitch: -0.4 });

    expect(simulation.read("airspeed")).toBeGreaterThan(25);

    const before = whereabouts(simulation).heading;

    fly(simulation, 5, { roll: 0.5 });

    const { heading, bank } = whereabouts(simulation);

    expect(bank).toBeGreaterThan(18);
    expect(bank).toBeLessThan(28);
    expect(heading - before).toBeGreaterThan(15);
  });

  it("climbs with the lever that hovered, once it flies forward", () => {
    const simulation = start();

    fly(simulation, 10, { throttle: HOVER });

    const hovering = bladesOf(simulation).thrustNewtons;

    fly(simulation, 15, { pitch: -0.25 });

    // The same lever, and air it has not pushed down yet: it climbs
    expect(bladesOf(simulation).thrustNewtons).toBeGreaterThan(0.95 * hovering);
    expect(whereabouts(simulation).position.y).toBeGreaterThan(300);
  });
});

describe("a helicopter without engines", () => {
  it("windmills down without engines, its rotor still turning", () => {
    const simulation = start(
      { position: [0, 1500, 0], airspeedMetersPerSecond: 35, fuelKilograms: 0 },
      { fuelKilograms: 800 },
    );

    fly(simulation, 25, { throttle: 0.12 });

    const { position } = whereabouts(simulation);
    const { rotorSpeedRadiansPerSecond } = bladesOf(simulation);

    expect(rotorSpeedRadiansPerSecond).toBeGreaterThan(0.85 * ROTOR_SPEED);
    // Falling free it would be 3000 m lower
    expect(position.y).toBeGreaterThan(900);
    expect(position.y).toBeLessThan(1350);
  });

  it("loses its rotor's speed if the lever stays up without engines", () => {
    const simulation = start(
      { position: [0, 1500, 0], fuelKilograms: 0 },
      { fuelKilograms: 800 },
    );

    fly(simulation, 4, { throttle: 0.6 });

    expect(bladesOf(simulation).rotorSpeedRadiansPerSecond).toBeLessThan(
      0.75 * ROTOR_SPEED,
    );
  });
});

describe("a helicopter near the ground", () => {
  it("stands on its wheels, and lifts off them", () => {
    const simulation = start({ isOnGround: true });

    fly(simulation, 3, { throttle: 0.05 });

    const standing = whereabouts(simulation);

    expect(standing.position.length()).toBeLessThan(2.2);
    expect(Math.abs(standing.bank)).toBeLessThan(2);

    fly(simulation, 10, { throttle: HOVER + 0.05 });

    const { position, bank } = whereabouts(simulation);

    expect(position.y).toBeGreaterThan(6);
    expect(Math.abs(position.x)).toBeLessThan(5);
    expect(Math.abs(bank)).toBeLessThan(5);
  });

  it("lifts more near the ground for the same lever", () => {
    const thrustAt = (height: number) => {
      const simulation = start({ position: [0, height, 0] });

      fly(simulation, 0.5, { throttle: HOVER });

      return bladesOf(simulation).thrustNewtons;
    };

    expect(thrustAt(4) / thrustAt(200)).toBeGreaterThan(1.04);
  });
});
