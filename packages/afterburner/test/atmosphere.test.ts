import { describe, expect, it } from "vitest";
import { atmosphere } from "../src/atmosphere";
import { jetState } from "../src/jetState";
import {
  resolveAfterburnerParams,
  resolveAfterburnerProfile,
} from "../src/presets";
import {
  defaultAfterburnerParams,
  defaultAfterburnerProfile,
} from "../src/types";

describe("atmosphere", () => {
  it("thins the air on a hot day, at the same pressure", () => {
    const hot = atmosphere({
      ...defaultAfterburnerProfile(),
      temperatureOffsetKelvin: 30,
    });

    expect(hot.pressure).toBeCloseTo(1);
    expect(hot.density).toBeLessThan(1);
  });

  it("rams an inlet that is moving", () => {
    const still = atmosphere(defaultAfterburnerProfile());
    const flying = atmosphere({
      ...defaultAfterburnerProfile(),
      airspeedMetersPerSecond: 300,
    });

    expect(still.ram).toBeCloseTo(1);
    expect(flying.ram).toBeGreaterThan(1.5);
  });
});

const rocket = {
  params: resolveAfterburnerParams(undefined, "rocket-kerolox"),
  profile: resolveAfterburnerProfile(undefined, "rocket-kerolox"),
};

const at = (altitudeMeters: number) => ({
  ...rocket.profile,
  altitudeMeters,
});

describe("jetState in the air", () => {
  it("balloons and thins a rocket's plume as it climbs", () => {
    const low = jetState(rocket.params, 1, at(0), 1);
    const high = jetState(rocket.params, 1, at(30_000), 1);

    expect(high.pressureRatio).toBeGreaterThan(50 * low.pressureRatio);
    expect(high.radiusMeters).toBeGreaterThan(2 * low.radiusMeters);
    expect(high.thinning).toBeLessThan(low.thinning / 4);
  });

  it("quenches what burns in the plume once the air is too thin", () => {
    const low = jetState(rocket.params, 1, at(0), 1);
    const high = jetState(rocket.params, 1, at(60_000), 1);

    expect(high.afterburningKelvin).toBeLessThan(low.afterburningKelvin * 0.1);
  });

  it("keeps a jet's pressure ratio with altitude, the inlet thinning too", () => {
    const params = defaultAfterburnerParams();
    const profile = defaultAfterburnerProfile();

    const low = jetState(params, 1, profile);
    const high = jetState(params, 1, { ...profile, altitudeMeters: 11_000 });

    expect(high.pressureRatio).toBeCloseTo(low.pressureRatio);
  });

  it("stretches the core and the shock train in flight", () => {
    const params = defaultAfterburnerParams();
    const profile = defaultAfterburnerProfile();

    const still = jetState(params, 1, profile);
    const flying = jetState(params, 1, {
      ...profile,
      airspeedMetersPerSecond: 250,
    });

    expect(flying.coreLengthMeters).toBeGreaterThan(
      still.coreLengthMeters * 1.2,
    );
    expect(flying.shockLengthMeters).toBeGreaterThan(still.shockLengthMeters);
  });
});

describe("jetState's nozzle in the air", () => {
  it("opens a jet's nozzle with the ram, keeping its exit near design", () => {
    const params = defaultAfterburnerParams();
    const profile = defaultAfterburnerProfile();

    const still = jetState(params, 1, profile);
    const cruise = jetState(params, 1, {
      ...profile,
      airspeedMetersPerSecond: 250,
    });
    const dash = jetState(params, 1, {
      ...profile,
      airspeedMetersPerSecond: 560,
    });

    // Standing, the nozzle is as built
    expect(still.lipTemperatureKelvin).toBeCloseTo(still.exitTemperatureKelvin);

    // Subsonic, it opens just enough to hold its pressure ratio
    expect(cruise.pressureRatio).toBeCloseTo(still.pressureRatio);
    expect(cruise.lipTemperatureKelvin).toBeLessThan(
      still.lipTemperatureKelvin,
    );

    // Past its widest, the ram outruns it, but nothing like a fixed nozzle
    expect(dash.pressureRatio).toBeGreaterThan(still.pressureRatio);
    expect(dash.pressureRatio).toBeLessThan(2);
    expect(dash.exitTemperatureKelvin).toBeCloseTo(still.exitTemperatureKelvin);
  });

  it("leaves a rocket's bell as built", () => {
    const flying = jetState(rocket.params, 1, {
      ...rocket.profile,
      airspeedMetersPerSecond: 600,
    });

    expect(flying.lipTemperatureKelvin).toBeCloseTo(
      flying.exitTemperatureKelvin,
    );
  });
});
