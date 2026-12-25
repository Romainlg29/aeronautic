import { describe, expect, it } from "vitest";
import {
  dropDiameter,
  dropExtinction,
  dropFallSpeed,
  hydroplaningSpeed,
  isHydroplaning,
  moveCloud,
  moveDrops,
  rubberWorn,
  slideTread,
  slidingFriction,
  spinUpSeconds,
  sprayElevation,
  sprayLaunchSpeed,
  tireLoad,
  waterDisplaced,
  wheelInertia,
  type Slide,
} from "../src/physics";

const KNOTS = 3600 / 1852;
const PSI = 6894.757;

const freshSlide = (dragNewtons = 30_000): Slide => ({
  treadKilograms: 40,
  dragNewtons,
  slipMetersPerSecond: 70,
  slidJoules: 0,
});

/** All the heat of a spin-up, in steps of a length. */
const spinUp = (slide: Slide, stepSeconds: number) => {
  let joules = 0;

  for (let step = 0; step < 1000 && slide.slipMetersPerSecond > 0; step++) {
    slideTread(slide, stepSeconds);
    joules += slide.slidJoules;
  }

  return joules;
};

describe("A wheel's spin-up", () => {
  it("costs the wheel's own energy, whatever the load and the frame rate", () => {
    const energy = 0.5 * 40 * 70 ** 2;

    expect(spinUp(freshSlide(), 1 / 60)).toBeCloseTo(energy, 3);
    expect(spinUp(freshSlide(), 1 / 144)).toBeCloseTo(energy, 3);
    expect(spinUp(freshSlide(5000), 1 / 60)).toBeCloseTo(energy, 3);
  });

  it("takes a 747's wheel about the tenth of a second measured", () => {
    const seconds = spinUpSeconds({
      treadKilograms: 46.2 / 0.622 ** 2,
      dragNewtons: 0.5 * tireLoad(295_743, 16),
      slipMetersPerSecond: 75.6,
      slidJoules: 0,
    });

    expect(seconds).toBeGreaterThan(0.05);
    expect(seconds).toBeLessThan(0.2);
  });

  it("wears 16.7 g off a 747's tire at 80 m/s", () => {
    const treadKilograms = wheelInertia(0.622, 0.483) / 0.622 ** 2;

    expect(rubberWorn(0.5 * treadKilograms * 80 ** 2)).toBeCloseTo(0.0167, 6);
  });

  it("does nothing where nothing drags the tread", () => {
    const slide = freshSlide(0);

    slideTread(slide, 1);
    expect(slide.slidJoules).toBe(0);
    expect(slide.slipMetersPerSecond).toBe(70);
  });
});

describe("Hydroplaning", () => {
  it("starts at nine knots a root psi, and 7.7 for a wheel not turning", () => {
    expect(hydroplaningSpeed(200 * PSI) * KNOTS).toBeCloseTo(
      9 * Math.sqrt(200),
      6,
    );
    expect(hydroplaningSpeed(200 * PSI, false) * KNOTS).toBeCloseTo(
      7.7 * Math.sqrt(200),
      6,
    );
  });

  it("needs the water deep and the tire fast", () => {
    expect(isHydroplaning(3e-3, 70, 60)).toBe(true);
    expect(isHydroplaning(3e-3, 50, 60)).toBe(false);
    expect(isHydroplaning(1e-3, 70, 60)).toBe(false);
  });

  it("leaves a tread almost no friction", () => {
    const wet = { dryFriction: 0.5, wetFriction: 0.2, waterDepthMeters: 3e-3 };

    expect(slidingFriction({ ...wet, waterDepthMeters: 0 }, false)).toBe(0.5);
    expect(slidingFriction(wet, false)).toBeCloseTo(0.2);
    expect(slidingFriction(wet, true)).toBeLessThan(0.05);
  });
});

describe("The spray", () => {
  it("is the water in the tire's track", () => {
    expect(waterDisplaced(3e-3, 0.3)).toBeCloseTo(0.9);
    expect(waterDisplaced(-1, 0.3)).toBe(0);
  });

  it("leaves faster and lower up to hydroplaning, and no more past it", () => {
    expect(sprayLaunchSpeed(60, 66)).toBeGreaterThan(sprayLaunchSpeed(30, 66));
    expect(sprayLaunchSpeed(90, 66)).toBe(sprayLaunchSpeed(66, 66));
    expect(sprayElevation(0, 66)).toBeCloseTo((40 * Math.PI) / 180);
    expect(sprayElevation(90, 66)).toBeCloseTo((20 * Math.PI) / 180);
  });

  it("falls as raindrops are measured to", () => {
    // Gunn and Kinzer (1949): 4.03 m/s at 1 mm, 0.27 m/s at 0.1 mm
    expect(dropFallSpeed(1e-3, 1.2)).toBeCloseTo(4.03, 0);
    expect(dropFallSpeed(1e-4, 1.2)).toBeCloseTo(0.27, 1);
  });

  it("is finer, and stops more light, the faster the air", () => {
    const slow = dropDiameter(20, 1.225);
    const fast = dropDiameter(70, 1.225);

    expect(slow).toBeGreaterThan(fast);
    expect(dropExtinction(fast)).toBeGreaterThan(dropExtinction(slow));
    expect(dropDiameter(0, 1.225)).toBe(5e-3);
  });
});

describe("A puff's motion", () => {
  const start = {
    sigmaMeters: 0.1,
    speedMetersPerSecond: 20,
    fallMetersPerSecond: 6,
  };
  const still = { travelMeters: 0, fallenMeters: 0, sigmaMeters: 0 };

  it("starts where and as fast as it was thrown", () => {
    const step = 1e-5;

    for (const moved of [
      moveCloud(start, step, 0, { ...still }),
      moveDrops(start, step, { ...still }),
    ]) {
      expect(moved.travelMeters / step).toBeCloseTo(20, 1);
      expect(moved.sigmaMeters).toBeCloseTo(0.1, 3);
    }
  });

  it("keeps a cloud's momentum as it takes in air", () => {
    const step = 1e-4;
    const before = moveCloud(start, 1, 0, { ...still });
    const after = moveCloud(start, 1 + step, 0, { ...still });
    const speed = (after.travelMeters - before.travelMeters) / step;

    expect(speed * before.sigmaMeters ** 3).toBeCloseTo(20 * 0.1 ** 3, 4);
  });

  it("brings drops to their fall speed", () => {
    const before = moveDrops(start, 5, { ...still });
    const after = moveDrops(start, 5.1, { ...still });

    expect((after.fallenMeters - before.fallenMeters) / 0.1).toBeCloseTo(6, 3);
  });
});
