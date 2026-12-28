import { moistAir } from "@aeronautic/core";
import { Vector3 } from "three";
import { describe, expect, it } from "vitest";
import {
  bladeCoverage,
  coreRadius,
  downwashAt,
  fallSpeed,
  frictionVelocity,
  inducedVelocity,
  liftedFlux,
  liftThreshold,
  outwash,
  rotorThrust,
  seenChord,
  tipCirculation,
  vortexCloud,
  wallJetHeight,
  wallJetSpeed,
} from "../src/physics";
import { ROTOR_SURFACE } from "../src/surfaces";

const DISC = { radiusMeters: 8.18, blades: 4, chordMeters: 0.53 };
const WEIGHT = 78_450;

const hoverAt = (heightMeters: number, airspeedMetersPerSecond = 0) =>
  outwash({
    thrustNewtons: WEIGHT,
    radiusMeters: DISC.radiusMeters,
    heightMeters,
    densityKilogramsPerCubicMeter: 1.225,
    airspeedMetersPerSecond,
  });

describe("momentum theory", () => {
  it("pushes down as much momentum as it lifts", () => {
    const induced = inducedVelocity(WEIGHT, DISC.radiusMeters, 1.225);
    const flow = 1.225 * Math.PI * DISC.radiusMeters ** 2 * induced;

    expect(flow * 2 * induced).toBeCloseTo(WEIGHT, 3);
  });

  it("draws less air down as it flies along, as Glauert has it", () => {
    const hover = inducedVelocity(WEIGHT, DISC.radiusMeters, 1.225);
    const flying = inducedVelocity(WEIGHT, DISC.radiusMeters, 1.225, 40);

    expect(flying * Math.hypot(40, flying)).toBeCloseTo(hover * hover, 6);
  });

  it("lifts nothing once stopped", () => {
    expect(rotorThrust(DISC, WEIGHT, 27, 1.225)).toBe(WEIGHT);
    expect(rotorThrust(DISC, WEIGHT, 0, 1.225)).toBe(0);
  });
});

describe("the outwash", () => {
  it("lets no air through the ground", () => {
    const flow = hoverAt(8);

    for (const x of [0, 3, 9, 20, 60]) {
      const air = downwashAt(flow, new Vector3(x, 0, 0), new Vector3());

      expect(Math.abs(air.y)).toBeLessThan(1e-9);
    }
  });

  it("blows down under the disc and out along the ground", () => {
    const flow = hoverAt(8);
    const under = downwashAt(flow, new Vector3(3, 6, 0), new Vector3());
    const out = downwashAt(flow, new Vector3(0, 0.3, 14), new Vector3());

    expect(under.y).toBeLessThan(-8);
    expect(out.z).toBeGreaterThan(8);
    expect(Math.abs(out.x)).toBeLessThan(1e-9);
  });

  it("slows and thickens as it spreads, with no step where it starts", () => {
    const flow = hoverAt(8);
    const start = Math.SQRT2 * DISC.radiusMeters;

    expect(wallJetSpeed(flow, start - 1e-6)).toBeCloseTo(
      wallJetSpeed(flow, start + 1e-6),
      4,
    );
    expect(wallJetSpeed(flow, 40)).toBeLessThan(wallJetSpeed(flow, 20) / 2);
    expect(wallJetHeight(flow, 40)).toBeGreaterThan(wallJetHeight(flow, 20));
  });

  it("dies away from high up, and in fast forward flight", () => {
    const low = hoverAt(12).peakMetersPerSecond;

    expect(hoverAt(150).peakMetersPerSecond).toBeLessThan(low / 2);
    expect(hoverAt(12, 30).peakMetersPerSecond).toBeLessThan(low / 10);
    expect(hoverAt(12, 10).aftMeters).toBeGreaterThan(0);
  });
});

describe("what it lifts", () => {
  it("lifts grains of a tenth of a millimetre first", () => {
    const easiest = liftThreshold(90e-6, 2650);

    expect(easiest).toBeCloseTo(0.22, 1);
    expect(liftThreshold(10e-6, 2650)).toBeGreaterThan(easiest);
    expect(liftThreshold(1e-3, 2650)).toBeGreaterThan(easiest);
  });

  it("lifts nothing under the threshold, nor ever off concrete", () => {
    const { dust, hard } = ROTOR_SURFACE;

    expect(liftedFlux(dust.thresholdMetersPerSecond, dust, 1.225)).toBe(0);
    expect(liftedFlux(1, dust, 1.225)).toBeGreaterThan(0);
    expect(liftedFlux(50, hard, 1.225)).toBe(0);
  });

  it("rubs a hover's ground past dust's threshold", () => {
    expect(frictionVelocity(hoverAt(8), 14)).toBeGreaterThan(
      ROTOR_SURFACE.dust.thresholdMetersPerSecond,
    );
  });

  it("drops sand far faster than dust", () => {
    const dust = fallSpeed(ROTOR_SURFACE.dust, 1.225);

    expect(dust).toBeCloseTo(0.032, 2);
    expect(fallSpeed(ROTOR_SURFACE.sand, 1.225)).toBeGreaterThan(10 * dust);
  });
});

describe("the tips' vortices", () => {
  const circulation = tipCirculation({
    disc: DISC,
    thrustNewtons: WEIGHT,
    rotorSpeedRadiansPerSecond: 27,
    densityKilogramsPerCubicMeter: 1.225,
  });

  it("condense in moist air and not in dry", () => {
    const core = coreRadius(DISC.chordMeters, circulation, 0);
    const cloud = (humidity: number) =>
      vortexCloud(moistAir(0, humidity), circulation, core).extinctionMeters;

    expect(cloud(0.3)).toBe(0);
    expect(cloud(0.95)).toBeGreaterThan(cloud(0.8));
  });

  it("clear as their cores spread", () => {
    const cloud = (ageSeconds: number) =>
      vortexCloud(
        moistAir(0, 0.9),
        circulation,
        coreRadius(DISC.chordMeters, circulation, ageSeconds),
      ).extinctionMeters;

    expect(cloud(1)).toBeLessThan(cloud(0) / 10);
  });
});

describe("a shutter on the blades", () => {
  it("sees a still blade as it is", () => {
    expect(bladeCoverage(0, 0, 4, 0.05)).toBeCloseTo(1);
    expect(bladeCoverage(0.3, 0, 4, 0.05)).toBeCloseTo(0);
  });

  it("sees an even disc over whole turns, as much as there is blade", () => {
    const share = (4 * 2 * 0.05) / (2 * Math.PI);

    for (const azimuth of [0, 0.4, 2, 5]) {
      expect(bladeCoverage(azimuth, 2 * Math.PI, 4, 0.05)).toBeCloseTo(share);
    }
  });

  it("agrees with a slow sum over the exposure", () => {
    const swept = 0.7;
    const half = 0.06;

    for (let azimuth = 0; azimuth < 1.5; azimuth += 0.11) {
      let covered = 0;

      for (let step = 0; step < 20_000; step++) {
        const from = azimuth - ((step + 0.5) / 20_000) * swept;
        const spacing = Math.PI / 2;
        const nearest = from - Math.round(from / spacing) * spacing;

        if (Math.abs(nearest) < half) covered++;
      }

      expect(bladeCoverage(azimuth, swept, 4, half)).toBeCloseTo(
        covered / 20_000,
        3,
      );
    }
  });
});

describe("a pitched blade", () => {
  /** Its two edges, carried down the line of sight onto the disc */
  const castOnDisc = (pitch: number, look: readonly [number, number]) => {
    const [along, down] = look;
    const edge = (side: number) => {
      const height = side * Math.sin(pitch);

      return side * Math.cos(pitch) + (height * along) / down;
    };

    return Math.abs(edge(0.5) - edge(-0.5));
  };

  it("covers what its edges cast on the disc, from either side", () => {
    for (const pitch of [0, 0.3, 0.8]) {
      for (const along of [-1.5, -0.4, 0, 0.4, 1.5]) {
        expect(seenChord(pitch, along)).toBeCloseTo(
          castOnDisc(pitch, [along, 1]),
          6,
        );
      }
    }
  });

  it("stays finite edge on", () => {
    expect(seenChord(0.4, Infinity)).toBeLessThan(3);
  });
});
