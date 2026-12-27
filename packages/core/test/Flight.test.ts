import { describe, expect, it } from "vitest";
import { Object3D, Vector3 } from "three";
import { moistAir } from "../src/atmosphere";
import { Flight } from "../src/Flight";

const RADIANS_PER_DEGREE = Math.PI / 180;

/**
 * Fly an object for a while, a step at a time, tracking it.
 * @param flight The flight
 * @param object The object
 * @param step Moves the object by one step
 * @param timing How many steps, and how long each one is
 */
const fly = (
  flight: Flight,
  object: Object3D,
  step: (object: Object3D, deltaSeconds: number) => void,
  { frames = 120, deltaSeconds = 1 / 60 } = {},
) => {
  flight.track(object, deltaSeconds);

  for (let frame = 0; frame < frames; frame++) {
    step(object, deltaSeconds);
    object.updateMatrixWorld();
    flight.track(object, deltaSeconds);
  }
};

describe("Flight", () => {
  it("works out the air and the speeds from what is written", () => {
    const flight = new Flight({
      airspeedMetersPerSecond: 340.3,
      altitudeMeters: 0,
      relativeHumidity: 0,
    });

    expect(flight.values.mach).toBeCloseTo(1, 2);
    expect(flight.values.densityRatio).toBeCloseTo(1, 2);
    expect(flight.values.dynamicPressurePascals).toBeCloseTo(
      0.5 * 1.225 * 340.3 * 340.3,
      -2,
    );
  });

  it("reads the same air as the atmosphere", () => {
    const flight = new Flight({
      altitudeMeters: 9000,
      temperatureOffsetKelvin: 4,
      relativeHumidity: 0.3,
    });

    const air = moistAir(9000, 0.3, 4);

    expect(flight.values.temperatureKelvin).toBe(air.temperatureKelvin);
    expect(flight.values.densityKilogramsPerCubicMeter).toBe(
      air.densityKilogramsPerCubicMeter,
    );
    expect(flight.values.soundMetersPerSecond).toBe(air.soundMetersPerSecond);
  });

  it("keeps one values object for its life", () => {
    const flight = new Flight();
    const values = flight.values;

    flight.set({ airspeedMetersPerSecond: 200, altitudeMeters: 5000 });

    expect(flight.values).toBe(values);
    expect(values.airspeedMetersPerSecond).toBe(200);
  });

  it("counts and tells of writes, and only of real ones", () => {
    const flight = new Flight();
    let heard = 0;

    const stop = flight.subscribe(() => heard++);

    flight.set({ throttle: 0.5 });
    flight.set({ throttle: 0.5 });
    flight.set({ throttle: 0.7, pitch: 0.2 });

    expect(heard).toBe(2);
    expect(flight.version).toBe(2);

    stop();
    flight.set({ throttle: 1 });

    expect(heard).toBe(2);
  });

  it("thins with the altitude", () => {
    const flight = new Flight({ airspeedMetersPerSecond: 250 });
    const low = flight.values.dynamicPressurePascals;

    flight.set({ altitudeMeters: 10_000 });

    expect(flight.values.dynamicPressurePascals).toBeLessThan(low / 2);
    expect(flight.values.mach).toBeGreaterThan(250 / 340.3);
  });
});

describe("Flight.track, straight and level", () => {
  it("only starts watching on its first call", () => {
    const flight = new Flight();

    flight.track(new Object3D(), 1 / 60);

    expect(flight.version).toBe(0);
  });

  it("reads level flight: the speed, no angles, one g", () => {
    const flight = new Flight();
    const object = new Object3D();

    fly(flight, object, (object, dt) => object.translateZ(-200 * dt));

    expect(flight.values.airspeedMetersPerSecond).toBeCloseTo(200, 0);
    expect(flight.values.angleOfAttackRadians).toBeCloseTo(0, 3);
    expect(flight.values.sideslipRadians).toBeCloseTo(0, 3);
    expect(flight.values.loadFactor).toBeCloseTo(1, 2);
  });

  it("reads the angle of attack with the nose above the path", () => {
    const flight = new Flight();
    const object = new Object3D();

    object.rotation.x = 6 * RADIANS_PER_DEGREE;

    fly(flight, object, (object, dt) => (object.position.z -= 200 * dt));

    expect(flight.values.angleOfAttackRadians / RADIANS_PER_DEGREE).toBeCloseTo(
      6,
      1,
    );
  });

  it("reads sideslip with the air from the right as positive", () => {
    const flight = new Flight();
    const object = new Object3D();

    fly(flight, object, (object, dt) => {
      object.position.z -= 200 * dt;
      object.position.x += 20 * dt;
    });

    expect(flight.values.sideslipRadians).toBeGreaterThan(0);
    expect(flight.values.sideslipRadians).toBeCloseTo(Math.asin(20 / 201), 2);
  });

  it("takes the wind out of the airspeed", () => {
    const flight = new Flight();
    const object = new Object3D();

    flight.track(object, 1 / 60, { windMetersPerSecond: [0, 0, -50] });

    for (let frame = 0; frame < 120; frame++) {
      object.position.z -= 200 / 60;
      object.updateMatrixWorld();
      flight.track(object, 1 / 60, { windMetersPerSecond: [0, 0, -50] });
    }

    expect(flight.values.airspeedMetersPerSecond).toBeCloseTo(150, 0);
  });
});

describe("Flight.track, over stepped physics", () => {
  it("reads a steady airspeed when the object only moves some frames", () => {
    const flight = new Flight();
    const object = new Object3D();
    let slowest = Infinity;
    let fastest = 0;

    for (let frame = 0; frame < 288; frame++) {
      object.position.z = (-Math.floor((frame / 144) * 60 + 1e-9) / 60) * 200;
      flight.track(object, 1 / 144);

      if (frame < 144) continue;

      const { airspeedMetersPerSecond } = flight.values;

      slowest = Math.min(slowest, airspeedMetersPerSecond);
      fastest = Math.max(fastest, airspeedMetersPerSecond);
    }

    expect(slowest).toBeGreaterThan(194);
    expect(fastest).toBeLessThan(206);
  });
});

describe("Flight.track, turning", () => {
  it("reads the load factor of a level turn", () => {
    const flight = new Flight();
    const object = new Object3D();

    const speed = 200;
    const radius = 1000;
    const loadFactor = (speed * speed) / radius / 9.80665;
    const bank = Math.atan(loadFactor);

    let angle = 0;

    fly(
      flight,
      object,
      (object, dt) => {
        angle += (speed / radius) * dt;

        // Round a circle about the origin, nose along it, banked into it
        object.position.set(
          radius * Math.cos(angle),
          0,
          -radius * Math.sin(angle),
        );
        object.rotation.set(0, angle + Math.PI, 0, "YXZ");
        object.rotation.z = -bank;
      },
      { frames: 240 },
    );

    expect(flight.values.loadFactor).toBeCloseTo(Math.hypot(1, loadFactor), 1);
    expect(flight.values.yawRateRadiansPerSecond).not.toBe(0);
  });

  it("reads the rates in the aircraft's own frame, right, up and right", () => {
    const rate = (turn: (object: Object3D, angle: number) => void) => {
      const flight = new Flight();
      const object = new Object3D();

      fly(flight, object, (object, dt) => {
        object.translateZ(-100 * dt);
        turn(object, 0.5 * dt);
      });

      return flight.values;
    };

    // Right wing down: about the nose's axis, forward
    const roll = rate((object, angle) =>
      object.rotateOnAxis(new Vector3(0, 0, -1), angle),
    );

    expect(roll.rollRateRadiansPerSecond).toBeCloseTo(0.5, 2);
    expect(roll.pitchRateRadiansPerSecond).toBeCloseTo(0, 3);

    // Nose up: about the right wing
    const pitch = rate((object, angle) => object.rotateX(angle));

    expect(pitch.pitchRateRadiansPerSecond).toBeCloseTo(0.5, 2);

    // Nose right: about down
    const yaw = rate((object, angle) => object.rotateY(-angle));

    expect(yaw.yawRateRadiansPerSecond).toBeCloseTo(0.5, 2);
  });
});

describe("Flight.track, measured in the world", () => {
  it("reads the altitude above sea level when given", () => {
    const flight = new Flight({ altitudeMeters: 123 });
    const object = new Object3D();

    object.position.y = 3000;

    fly(flight, object, (object, dt) => object.translateZ(-100 * dt), {
      frames: 4,
    });

    expect(flight.values.altitudeMeters).toBe(123);

    flight.track(object, 1 / 60, { seaLevelY: -500 });

    expect(flight.values.altitudeMeters).toBe(3500);
  });

  it("tracks a model that flies along +X", () => {
    const flight = new Flight();
    const object = new Object3D();

    flight.track(object, 1 / 60, { forward: [1, 0, 0] });

    for (let frame = 0; frame < 120; frame++) {
      object.position.x += 150 / 60;
      object.updateMatrixWorld();
      flight.track(object, 1 / 60, { forward: [1, 0, 0] });
    }

    expect(flight.values.airspeedMetersPerSecond).toBeCloseTo(150, 0);
    expect(flight.values.angleOfAttackRadians).toBeCloseTo(0, 3);
  });
});
