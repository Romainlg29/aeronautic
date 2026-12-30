import { describe, expect, it } from "vitest";
import { propellerLoads } from "../src/blades/propellerLoads";
import { rotorLoads } from "../src/blades/rotorLoads";

const SEA_LEVEL = {
  densityKilogramsPerCubicMeter: 1.225,
  soundMetersPerSecond: 340.3,
};

/** NACA report 594's propeller C, plan form 5868-9, its blades made even */
const PROPELLER = {
  radiusMeters: 1.524,
  blades: 3,
  chordMeters: 0.189,
  rootMeters: 0.305,
  twistRadians: 0.42,
  zeroLiftRadians: 0.07,
};
const TURNS_PER_SECOND = 1000 / 60;
const DIAMETER = 2 * PROPELLER.radiusMeters;

/**
 * Table III, where the blades pull hard: their angle, V/nD, then C_T, C_P and
 * the efficiency. The design notes have the rows it does worse on
 */
const MEASURED = [
  [15, 0, 0.1322, 0.0584, 0],
  [15, 0.4, 0.0826, 0.0514, 0.643],
  [25, 0.4, 0.1538, 0.1338, 0.46],
  [25, 0.8, 0.1037, 0.1062, 0.788],
  [35, 0.5, 0.1582, 0.2377, 0.335],
  [35, 1, 0.1442, 0.2015, 0.715],
  [35, 1.3, 0.1048, 0.1644, 0.828],
  [45, 1, 0.1631, 0.3498, 0.467],
  [45, 2, 0.0986, 0.2427, 0.813],
] as const;

const turnPropeller = (pitchDegrees: number, advance: number) => {
  const loads = propellerLoads(
    PROPELLER,
    {
      ...SEA_LEVEL,
      bladePitchRadians: (pitchDegrees * Math.PI) / 180,
      rotorSpeedRadiansPerSecond: 2 * Math.PI * TURNS_PER_SECOND,
      airspeedMetersPerSecond: advance * TURNS_PER_SECOND * DIAMETER,
    },
    { thrustNewtons: 0, torqueNewtonMeters: 0 },
  );
  const scale =
    SEA_LEVEL.densityKilogramsPerCubicMeter *
    TURNS_PER_SECOND ** 2 *
    DIAMETER ** 4;

  return {
    thrust: loads.thrustNewtons / scale,
    power: (2 * Math.PI * loads.torqueNewtonMeters) / (scale * DIAMETER),
  };
};

describe("a propeller", () => {
  it.each(MEASURED)(
    "pulls hard within a fifth of NACA's at %i° and V/nD %f",
    (...[pitch, advance, thrust, power, efficiency]) => {
      const found = turnPropeller(pitch, advance);

      expect(Math.abs(found.thrust / thrust - 1)).toBeLessThan(0.2);
      expect(Math.abs(found.power / power - 1)).toBeLessThan(0.2);
      expect(
        Math.abs((advance * found.thrust) / found.power - efficiency),
      ).toBeLessThan(0.08);
    },
  );

  it("brakes, and is turned by the air, when it flies too fast", () => {
    const found = turnPropeller(15, 1.2);

    expect(found.thrust).toBeLessThan(0);
    expect(found.power).toBeLessThan(0);
  });

  it("does nothing stopped", () => {
    const loads = { thrustNewtons: 1, torqueNewtonMeters: 1 };

    propellerLoads(
      PROPELLER,
      {
        ...SEA_LEVEL,
        bladePitchRadians: 0.3,
        rotorSpeedRadiansPerSecond: 0,
        airspeedMetersPerSecond: 50,
      },
      loads,
    );
    expect(loads).toEqual({ thrustNewtons: 0, torqueNewtonMeters: 0 });
  });
});

/** A UH-60A's main rotor */
const ROTOR = {
  radiusMeters: 8.18,
  blades: 4,
  chordMeters: 0.53,
  rootMeters: 0.4,
  twistRadians: 0.31,
  zeroLiftRadians: 0,
};
const ROTOR_SPEED = 27;
const TIP_SPEED = ROTOR_SPEED * ROTOR.radiusMeters;
const DISC_FORCE =
  SEA_LEVEL.densityKilogramsPerCubicMeter *
  Math.PI *
  ROTOR.radiusMeters ** 2 *
  TIP_SPEED ** 2;

/** Its flat plate, 35.14 ft², over the disc's area */
const FUSELAGE = 3.265 / (Math.PI * ROTOR.radiusMeters ** 2);

const turnRotor = (collectiveRadians: number, along = 0, through = 0) =>
  rotorLoads(
    ROTOR,
    {
      ...SEA_LEVEL,
      collectiveRadians,
      rotorSpeedRadiansPerSecond: ROTOR_SPEED,
      alongMetersPerSecond: along * TIP_SPEED,
      throughMetersPerSecond: through * TIP_SPEED,
    },
    {
      thrustNewtons: 0,
      torqueNewtonMeters: 0,
      inducedMetersPerSecond: 0,
      flapBackRadians: 0,
    },
  );

/** Level flight: the disc leans to pull the fuselage along, lifting `weight` */
const trim = (weight: number, along: number) => {
  const through = (0.5 * along ** 3 * FUSELAGE) / weight;
  let least = 0;
  let most = 0.6;

  for (let step = 0; step < 40; step++) {
    const middle = (least + most) / 2;
    const lifted = turnRotor(middle, along, through).thrustNewtons / DISC_FORCE;

    if (lifted < weight) least = middle;
    else most = middle;
  }

  const loads = turnRotor(least, along, through);

  return {
    loads,
    collective: least,
    power: loads.torqueNewtonMeters / (DISC_FORCE * ROTOR.radiusMeters),
  };
};

describe("a helicopter's rotor", () => {
  it("hovers as well as a good one, three quarters of perfectly", () => {
    const { power, collective } = trim(0.0065, 0);
    const merit = 0.0065 ** 1.5 / Math.SQRT2 / power;

    expect(merit).toBeGreaterThan(0.68);
    expect(merit).toBeLessThan(0.8);
    expect(collective).toBeGreaterThan(0.1);
    expect(collective).toBeLessThan(0.25);
  });

  // Yeo, Bousman and Johnson, figure 2a, read off the flights' points. They
  // are the engines' power, with the tail rotor and the gearbox in it
  it.each([
    [0.15, 0.00035],
    [0.2, 0.00036],
    [0.26, 0.00042],
    [0.31, 0.00055],
  ])("takes the UH-60A's power, less its tail's, at μ = %f", (along, power) => {
    const share = trim(0.0065, along).power / power;

    expect(share).toBeGreaterThan(0.75);
    expect(share).toBeLessThan(1);
  });

  it("draws the air momentum says, and tilts back in the wind", () => {
    const { loads } = trim(0.0065, 0);
    const ideal = Math.sqrt(0.0065 / 2) * TIP_SPEED;

    expect(loads.inducedMetersPerSecond / ideal).toBeCloseTo(
      Math.sqrt(1.15),
      2,
    );
    expect(loads.flapBackRadians).toBe(0);
    expect(trim(0.0065, 0.2).loads.flapBackRadians).toBeGreaterThan(0.02);
  });

  it("lifts no more than its blades can", () => {
    const solidity = (4 * 0.53) / (Math.PI * ROTOR.radiusMeters);

    expect(turnRotor(1).thrustNewtons / DISC_FORCE).toBeCloseTo(
      0.15 * solidity,
      5,
    );
  });

  it("takes more to climb", () => {
    expect(turnRotor(0.17, 0, 0.02).thrustNewtons).toBeLessThan(
      turnRotor(0.17).thrustNewtons,
    );
  });
});

describe("a helicopter's rotor coming down", () => {
  it("turns by itself in a descent, as fast as helicopters autorotate", () => {
    // Straight down with the engine out: what the air gives pays for the drag
    let sinking = 0;
    let loads = turnRotor(0.1);

    while (loads.torqueNewtonMeters > 0 && sinking < 100) {
      sinking += 0.1;
      loads = turnRotor(0.1, 0, -sinking / TIP_SPEED);
    }

    // What it would draw hovering with as much lift
    const hover = Math.sqrt(loads.thrustNewtons / DISC_FORCE / 2) * TIP_SPEED;

    // Leishman, Principles of Helicopter Aerodynamics: 1.7 to 1.9 times it
    expect(sinking / hover).toBeGreaterThan(1.5);
    expect(sinking / hover).toBeLessThan(2.1);
  });

  it("goes from a climb to a fast descent without a jump", () => {
    let last = turnRotor(0.17, 0, 0.05).thrustNewtons;

    for (let through = 0.05; through > -0.2; through -= 0.001) {
      const { thrustNewtons } = turnRotor(0.17, 0, through);

      expect(Math.abs(thrustNewtons - last) / DISC_FORCE).toBeLessThan(5e-4);
      last = thrustNewtons;
    }
  });
});
