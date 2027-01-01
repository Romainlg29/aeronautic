import {
  Group,
  Matrix4,
  Object3D,
  Plane,
  Quaternion,
  Scene,
  Vector3,
} from "three";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  liftedSpray,
  sprayExtinction,
  sprayFallSpeed,
} from "../src/spray/lifted";
import { SeaSpray } from "../src/spray/SeaSpray";
import { defaultSeaSpraySettings } from "../src/spray/seaSprayOptions";
import { SeaWash, surfaceWind } from "../src/spray/SeaWash";
import { WingVapor } from "../src/WingVapor";

const SEA = defaultSeaSpraySettings();
const LEVEL = new Plane(new Vector3(0, 1, 0), 0);

/** Aft along +x: its right is -z, as its left wing is +z */
const RIGHT = new Vector3(0, 0, -1);

const PULL = {
  airspeedMetersPerSecond: 230,
  angleOfAttackRadians: 0.1,
  altitudeMeters: 0,
};

/** What a wing in a pull does to the sea, banked and as high as said. */
const washAt = (heightMeters: number, bankRadians = 0, sea = LEVEL) => {
  const vapor = new WingVapor(PULL);
  const wash = new SeaWash();
  const toWorld = new Matrix4().compose(
    new Vector3(0, heightMeters, 0),
    new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), bankRadians),
    new Vector3(1, 1, 1),
  );

  wash.follow(vapor.state, toWorld, sea, RIGHT);
  wash.blow(vapor.state, SEA);
  vapor.dispose();

  return wash;
};

describe("the wind a wake makes along the water", () => {
  it("is a vortex's and its image's, right under it", () => {
    // Twice Γ / 2πh
    expect(surfaceWind(170, 3, 0)).toBeCloseTo(170 / (Math.PI * 3), 12);
    expect(surfaceWind(170, 3, 3)).toBeCloseTo(surfaceWind(170, 3, 0) / 2, 12);
  });

  it("lifts nothing from high up, and more the lower it is", () => {
    const [low, lower] = [5, 3].map(
      (height) => washAt(height).liftedKilogramsPerMeterSecond,
    );

    expect(washAt(100).liftedKilogramsPerMeterSecond).toBe(0);
    expect(low).toBeGreaterThan(0);
    expect(lower).toBeGreaterThan(low);
  });

  it("blows each way alike under a level wing", () => {
    const { winds } = washAt(4);

    winds.forEach((wind, lane) =>
      expect(wind).toBeCloseTo(-winds[winds.length - 1 - lane], 3),
    );
  });

  it("comes from the low wing in a bank", () => {
    // About the tail's axis: the left wing, +z, goes down
    const wash = washAt(8, 1);
    const lane = wash.laneAt(0.5);
    const across = wash.firstMeters + (lane + 0.5) * wash.laneMeters;

    expect(wash.lowestMeters).toBeLessThan(4);
    expect(across).toBeLessThan(0);
    expect(wash.liftedKilogramsPerMeterSecond).toBeGreaterThan(
      washAt(8).liftedKilogramsPerMeterSecond,
    );
  });

  it("counts its height from the sea it is given", () => {
    const lowered = new Plane(new Vector3(0, 1, 0), 9);

    expect(washAt(-5, 0, lowered).liftedKilogramsPerMeterSecond).toBeCloseTo(
      washAt(4).liftedKilogramsPerMeterSecond,
      9,
    );
  });
});

describe("the water it lifts", () => {
  it("starts at the threshold, whichever way it blows", () => {
    // 0.35 m/s of friction is 7 m/s of wind
    expect(liftedSpray(6.9, SEA, 1.225)).toBe(0);
    expect(liftedSpray(7.1, SEA, 1.225)).toBeGreaterThan(0);
    expect(liftedSpray(-20, SEA, 1.225)).toBe(liftedSpray(20, SEA, 1.225));
    expect(liftedSpray(Number.NaN, SEA, 1.225)).toBe(0);
  });

  it("falls as drops were measured to", () => {
    // Gunn and Kinzer, 1949: 0.27, 0.72 and 4.03 m/s
    expect(sprayFallSpeed(100e-6, 1.2)).toBeCloseTo(0.27, 1);
    expect(sprayFallSpeed(200e-6, 1.2)).toBeCloseTo(0.72, 1);
    expect(Math.abs(sprayFallSpeed(1e-3, 1.2) - 4.03)).toBeLessThan(0.3);
  });

  it("stops the light of twice its drops' shadow", () => {
    expect(sprayExtinction(150e-6)).toBeCloseTo(20, 9);
  });
});

/** A wing flown along the sea at 230 m/s, sixty frames a second. */
const fly = (heightMeters: number) => {
  let milliseconds = 1000;

  vi.spyOn(performance, "now").mockImplementation(() => milliseconds);

  const jet = new Group();
  const vapor = new WingVapor({ ...PULL, object: jet });
  const spray = new SeaSpray({ vapor });
  const scene = new Scene();
  const camera = new Object3D() as never;
  let frame = 0;

  jet.position.y = heightMeters;
  Object.assign(camera, {
    matrixWorldInverse: new Matrix4().makeTranslation(0, 0, -500),
  });
  scene.add(jet, vapor.mesh, spray.mesh);

  const draw = () => {
    milliseconds += 1000 / 60;
    frame++;
    jet.position.z -= 230 / 60;
    scene.updateMatrixWorld();
    spray.mesh.onBeforeRender(
      { info: { frame } } as never,
      scene,
      camera,
      null as never,
      null as never,
      null as never,
    );
  };

  return { spray, draw };
};

const drawFrames = (draw: () => void, frames: number) => {
  for (let frame = 0; frame < frames; frame++) draw();
};

describe("SeaSpray", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("leaves puffs behind a low pass, and none behind a high one", () => {
    const low = fly(3);

    drawFrames(low.draw, 30);
    expect(low.spray.state.isLifting).toBe(true);
    expect(low.spray.mesh.geometry.instanceCount).toBeGreaterThan(50);

    const high = fly(200);

    drawFrames(high.draw, 30);
    expect(high.spray.state.isLifting).toBe(false);
    expect(high.spray._pool.used).toBe(0);
  });

  it("lifts nothing over land", () => {
    const { spray, draw } = fly(3);

    spray.setSettings({ isOverWater: false });
    drawFrames(draw, 30);

    expect(spray._pool.used).toBe(0);
  });

  it("tells who listens when it starts and stops", () => {
    const { spray, draw } = fly(3);
    const changed = vi.fn();

    spray.subscribe(changed);
    drawFrames(draw, 30);
    expect(changed).toHaveBeenCalledTimes(1);

    spray.clear();
    expect(changed).toHaveBeenCalledTimes(2);
    expect(spray.state.isLifting).toBe(false);
    expect(spray._pool.used).toBe(0);
  });

  it("keeps no more puffs than its quality has", () => {
    const { spray, draw } = fly(3);

    spray.setQuality({ puffs: 100 });
    drawFrames(draw, 60);

    expect(spray._pool.used).toBe(100);
    expect(spray.mesh.geometry.instanceCount).toBeLessThanOrEqual(100);
  });
});
