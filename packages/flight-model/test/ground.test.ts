import { beforeEach, describe, expect, it } from "vitest";
import { Object3D, Vector3 } from "three";
import type { AircraftOptions } from "../src/aircraftOptions";
import {
  FlightModel,
  type FlightModelSettings,
  type PilotInput,
} from "../src/FlightModel";
import type { Placed } from "../src/placed";
import { fighter } from "./fixtures/fighterSetup";

const WHEELS: AircraftOptions["wheels"] = [
  { at: [-1.44, -1.9, 1.1] },
  { at: [1.44, -1.9, 1.1] },
  { at: [0, -2, -6.3], radiusMeters: 0.28 },
];
/** Its wheels' lowest point under its origin */
const STANDING = 2.28;
const PARKED: Placed = { isOnGround: true };
const WEIGHT = 20_000 * 9.80665;

const start = (
  settings: FlightModelSettings = {},
  placed: Placed = PARKED,
  options: Partial<AircraftOptions> = {},
) => {
  const simulation = new FlightModel({
    aircraft: fighter({ wheels: WHEELS, ...options }),
    groundY: 0,
    ...settings,
  });

  simulation.place(placed);

  return simulation;
};

const body = new Object3D();

const at = (simulation: FlightModel) => {
  simulation.pose(body);

  return body.position;
};

/** Which way its nose points, and how far up, degrees */
const nose = (simulation: FlightModel) => {
  simulation.pose(body);

  const { x, y } = new Vector3(0, 0, -1).applyQuaternion(body.quaternion);

  return { right: x, upDegrees: (Math.asin(y) * 180) / Math.PI };
};

const run = (
  simulation: FlightModel,
  seconds: number,
  input: Partial<PilotInput> = {},
  each?: () => void,
) => {
  simulation.input(input);

  for (let frame = 0; frame < seconds * 60; frame++) {
    simulation.update(1 / 60);
    each?.();
  }
};

const loads = (simulation: FlightModel) =>
  [0, 1, 2].map((wheel) => {
    const contact = { loadNewtons: 0, isOnGround: false, travelMeters: 0 };

    simulation.writeWheel(contact, wheel);

    return contact.isOnGround ? contact.loadNewtons : 0;
  });

describe("an aircraft on its wheels", () => {
  it("stands where the model has it, its weight on all three", () => {
    const parked = start();

    run(parked, 5, { brake: 1 });

    const [left, right, front] = loads(parked);

    expect(at(parked).y).toBeCloseTo(STANDING, 1);
    expect(at(parked).length()).toBeLessThan(STANDING + 0.1);
    expect(Math.abs(nose(parked).upDegrees)).toBeLessThan(0.5);
    expect(left + right + front).toBeCloseTo(WEIGHT, -3);
    expect(left).toBeCloseTo(right, -2);
    // Less the little that the idling engines turn it by
    expect(front / WEIGHT).toBeCloseTo(1.1 / 7.4, 1);
    expect(parked.read("wheelsOnGround")).toBe(3);
  });

  it("is held by its brakes and let go by them", () => {
    const held = start();

    run(held, 4, { throttle: 0.5, brake: 1 });
    expect(at(held).length()).toBeLessThan(STANDING + 0.5);

    run(held, 4, { brake: 0 });
    expect(at(held).z).toBeLessThan(-20);
  });

  it("stops in its brakes, and slides on ice", () => {
    const stopping = (groundFriction: number) => {
      const rolling = start(
        { groundFriction },
        { isOnGround: true, airspeedMetersPerSecond: 60 },
      );

      run(rolling, 25, { brake: 1 });

      return rolling;
    };
    const dry = stopping(0.7);
    const gone = -at(dry).z;

    expect(dry.read("airspeed")).toBeLessThan(0.1);
    // At about half a g, less what lift takes off the wheels
    expect(gone).toBeGreaterThan(300);
    expect(gone).toBeLessThan(700);
    expect(-at(stopping(0.1)).z).toBeGreaterThan(gone * 1.6);
  });
});

describe("an aircraft rolling", () => {
  it("steers with its pedals, and does not tip over", () => {
    for (const speed of [5, 30]) {
      const turning = start(
        {},
        { isOnGround: true, airspeedMetersPerSecond: speed },
      );

      run(turning, 2, { yaw: 1 });
      expect(nose(turning).right).toBeGreaterThan(0.05);
      expect(turning.read("wheelsOnGround")).toBe(3);
    }
  });

  it("rolls straight on in a crosswind", () => {
    const rolling = start(
      { windMetersPerSecond: [8, 0, 0] },
      { isOnGround: true, airspeedMetersPerSecond: 60 },
    );

    run(rolling, 4);
    expect(Math.abs(at(rolling).x)).toBeLessThan(5);
    expect(Math.abs(nose(rolling).right)).toBeLessThan(0.05);
  });

  it("stands on a slope that the terrain gives", () => {
    const slope = 0.05;
    const parked = start({ groundY: (_unused, z) => 100 - slope * z });

    run(parked, 5, { brake: 1 });
    expect(nose(parked).upDegrees).toBeCloseTo(2.86, 0);
    expect(at(parked).y).toBeCloseTo(100 + STANDING, 0);
    expect(Math.abs(at(parked).z)).toBeLessThan(1);
  });

  it("says what is missing", () => {
    expect(() => start({ groundY: null })).toThrow("Set `groundY`");
    expect(() => start({}, { isOnGround: true }, { wheels: [] })).toThrow(
      "Give `wheels`",
    );
  });
});

describe("a whole flight", () => {
  let jet: FlightModel;

  beforeEach(() => {
    jet = start();
  });

  it("takes off when it is pulled off the runway", () => {
    let liftOffSpeed = 0;

    run(jet, 30, { throttle: 1 }, () => {
      if (jet.read("airspeed") > 70) jet.input({ pitch: 0.5 });
      if (liftOffSpeed === 0 && jet.read("wheelsOnGround") === 0) {
        liftOffSpeed = jet.read("airspeed");
        jet.input({ pitch: 0, gear: 0 });
      }
      if (liftOffSpeed > 0) jet.input({ pitch: 0 });
    });

    expect(liftOffSpeed).toBeGreaterThan(65);
    expect(liftOffSpeed).toBeLessThan(110);
    expect(at(jet).y).toBeGreaterThan(30);
  });

  it("keeps its gear down while it stands on it", () => {
    run(jet, 5, { gear: 0, brake: 1 });
    expect(at(jet).y).toBeCloseTo(STANDING, 1);
  });

  it("lands, lowers its nose, and stops", () => {
    const landing = start(
      {},
      {
        position: [0, 45, 0],
        airspeedMetersPerSecond: 80,
        throttle: 0.2,
      },
    );
    let hardest = 0;
    let touchedAt = -1;
    let seconds = 0;
    let before = landing.read("height");

    run(landing, 1, { gear: 1 });
    run(landing, 45, {}, () => {
      seconds += 1 / 60;

      const height = landing.read("height");
      const sinking = (before - height) * 60;

      before = height;
      // Pulled just hard enough to sink more slowly, as a pilot flares
      if (touchedAt < 0 && height < 12) {
        landing.input({ pitch: Math.max((sinking - 1) * 0.1, 0) });
      }
      hardest = Math.max(hardest, landing.read("loadFactor"));
      if (touchedAt < 0 && landing.read("wheelsOnGround") > 0) {
        touchedAt = seconds;
        landing.input({ brake: 0.6, throttle: 0, pitch: 0 });
      }
    });

    expect(touchedAt).toBeGreaterThan(0);
    expect(hardest).toBeLessThan(3.5);
    expect(landing.read("airspeed")).toBeLessThan(0.2);
    expect(at(landing).y).toBeCloseTo(STANDING, 1);
  });
});

describe("the ground under the wing", () => {
  it("takes drag off and adds lift, less the higher it is", () => {
    const near = (height: number) => {
      const flying = start(
        {},
        {
          position: [0, height, 0],
          airspeedMetersPerSecond: 100,
        },
      );

      // An updraft: about 6° of angle of attack, and no time to fall
      flying.setSettings({ groundY: 0, windMetersPerSecond: [0, 10, 0] });
      run(flying, 0.05);

      const lift = flying.read("lift");

      return { lift, dragForLift: flying.read("drag") / lift ** 2 };
    };

    const [touching, low, high, higher] = [3, 8, 100, 200].map((height) =>
      near(height),
    );

    expect(touching.lift).toBeGreaterThan(low.lift * 1.03);
    expect(low.lift).toBeGreaterThan(high.lift);
    expect(touching.dragForLift).toBeLessThan(low.dragForLift * 0.98);
    expect(low.dragForLift).toBeLessThan(high.dragForLift);
    expect(high.lift / higher.lift).toBeCloseTo(1, 1);
  });
});
