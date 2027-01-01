import { Flight, puffTexel } from "@aeronautic/core";
import { Group, Matrix4, Object3D, Vector3 } from "three";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MissileSmoke } from "../src/missile/MissileSmoke";
import { missileSmokeSigma } from "../src/missile/smokeWidth";

const STEP_SECONDS = 1 / 60;
const SPEED = 600;

let milliseconds = 0;
let frame = 0;

beforeEach(() => {
  milliseconds = 1000;
  frame = 0;
  vi.spyOn(performance, "now").mockImplementation(() => milliseconds);
});

afterEach(() => void vi.restoreAllMocks());

const camera = Object.assign(new Object3D(), {
  projectionMatrix: new Matrix4(),
  matrixWorldInverse: new Matrix4(),
});

const render = (smoke: MissileSmoke) => {
  smoke.mesh.onBeforeRender(
    { info: { frame: frame++ } } as never,
    null as never,
    camera as never,
    null as never,
    null as never,
    null as never,
  );
};

/** Fly a missile along -Z for so long, drawing every frame. */
const fly = (smoke: MissileSmoke, missile: Object3D, seconds: number) => {
  for (let step = 0; step < Math.round(seconds / STEP_SECONDS); step++) {
    milliseconds += STEP_SECONDS * 1000;
    missile.position.z -= SPEED * STEP_SECONDS;
    render(smoke);
  }
};

type Puff = {
  name: number;
  extinction: number;
  sigma: number;
  position: Vector3;
  absorbed: number;
};

/** The puffs drawn, where they are in the world. */
const drawnPuffs = (smoke: MissileSmoke): Puff[] => {
  const data = smoke._puffs.image.data as Float32Array;
  const count = smoke.mesh.geometry.drawRange.count / 6;

  const puffs = Array.from({ length: count }, (_value, puff) => {
    const first = puffTexel(puff, 0, 1);
    const third = puffTexel(puff, 2, 1);

    return {
      name: data[first],
      extinction: data[first + 3],
      sigma: data[puffTexel(puff, 1, 1)],
      position: new Vector3()
        .fromArray(data, third)
        .applyMatrix4(smoke.mesh.matrixWorld),
      absorbed: data[third + 3],
    };
  });

  // With no smoke, one puff with nothing in it is drawn
  return puffs.filter((puff) => puff.sigma > 0 && puff.extinction > 0);
};

const launch = (options?: ConstructorParameters<typeof MissileSmoke>[0]) => {
  const smoke = new MissileSmoke(options);
  const missile = new Object3D();
  const motor = smoke.addMotor(missile, { burnSeconds: 2 });

  render(smoke);

  return { smoke, missile, motor };
};

const alongPath = (puffs: Puff[]) => puffs.map((puff) => -puff.position.z);

describe("MissileSmoke's trail", () => {
  it("runs from where the motor lit to the missile while it burns", () => {
    const { smoke, missile } = launch();

    fly(smoke, missile, 1);

    const along = alongPath(drawnPuffs(smoke));

    expect(Math.max(...along)).toBeGreaterThan(SPEED - 2);
    expect(Math.max(...along)).toBeLessThanOrEqual(SPEED + 1e-3);
    expect(Math.min(...along)).toBeGreaterThanOrEqual(-1e-3);
    expect(Math.min(...along)).toBeLessThan(5);
    expect(smoke.state).toMatchObject({ burning: 1, trails: 1 });
  });

  it("ends where the motor burnt out, as the missile flies on", () => {
    const { smoke, missile, motor } = launch();

    fly(smoke, missile, 4);

    const along = alongPath(drawnPuffs(smoke));

    expect(motor.burning).toBe(false);
    expect(Math.max(...along)).toBeLessThanOrEqual(2 * SPEED + 1e-3);
    expect(Math.max(...along)).toBeGreaterThan(2 * SPEED - 20);
    expect(smoke.state).toMatchObject({ burning: 0, trails: 1 });
  });

  it("stays once the missile is gone, each puff where it was left", () => {
    const { smoke, missile, motor } = launch();

    fly(smoke, missile, 1);

    // It hits, and its object is reused elsewhere
    motor.cut();
    missile.position.set(1e4, 1e4, 1e4);

    const before = new Map(
      drawnPuffs(smoke).map((puff) => [puff.name, puff.position]),
    );

    camera.position.set(300, 40, -200);
    camera.updateMatrixWorld();
    fly(smoke, missile, 0.5);

    const after = drawnPuffs(smoke);
    const kept = after.filter((puff) => before.has(puff.name));

    expect(kept.length).toBeGreaterThan(100);

    for (const puff of kept) {
      expect(puff.position.distanceTo(before.get(puff.name)!)).toBeLessThan(
        0.02,
      );
    }

    camera.position.set(0, 0, 0);
    camera.updateMatrixWorld();
  });
});

describe("MissileSmoke's air", () => {
  it("goes when it is older than it is drawn", () => {
    const { smoke, missile } = launch({ smokeSeconds: 3 });

    fly(smoke, missile, 4.9);
    expect(smoke.state.trails).toBe(1);

    fly(smoke, missile, 0.2);
    expect(smoke.state.trails).toBe(0);
    expect(drawnPuffs(smoke)).toHaveLength(0);
  });

  it("goes with the wind, in the world's axes", () => {
    const world = new Group();
    const { smoke, missile } = launch({
      object: world,
      windMetersPerSecond: [10, 0, 0],
    });

    world.rotation.y = Math.PI / 2;
    world.updateMatrixWorld(true);
    fly(smoke, missile, 0.5);

    const before = new Map(
      drawnPuffs(smoke).map((puff) => [puff.name, puff.position]),
    );

    fly(smoke, missile, 1);

    const kept = drawnPuffs(smoke).filter(({ name }) => before.has(name));

    expect(kept.length).toBeGreaterThan(10);

    for (const { name, position } of kept) {
      const moved = position.sub(before.get(name)!);

      expect(moved.x).toBeCloseTo(10, 1);
      expect(moved.z).toBeCloseTo(0, 1);
    }
  });

  it("follows a world that shifts under it", () => {
    const world = new Group();
    const { smoke, missile } = launch({ object: world });

    world.add(missile);
    fly(smoke, missile, 0.5);

    const before = drawnPuffs(smoke)[50].position;

    // The game brings its origin back: the clock stands still
    world.position.set(5000, 0, 0);
    world.updateMatrixWorld(true);
    render(smoke);

    expect(drawnPuffs(smoke)[50].position.x).toBeCloseTo(before.x + 5000, 1);
    expect(drawnPuffs(smoke)[50].position.z).toBeCloseTo(before.z, 1);
  });
});

describe("MissileSmoke's motors", () => {
  it("lays a metre's share of what it burns", () => {
    const { smoke, missile } = launch();

    fly(smoke, missile, 1.5);

    const [puff] = drawnPuffs(smoke).slice(200);

    // 13.5 kg/s at 600 m/s, 0.34 of it alumina, at 700 m²/kg
    expect(puff.extinction).toBeCloseTo((13.5 / SPEED) * 0.34 * 700, 1);
  });

  it("leaves no gap where a frame stutters", () => {
    const { smoke, missile } = launch();

    fly(smoke, missile, 0.5);

    // The frame takes 0.1 s, and the game only hears of it in the next one
    milliseconds += 100;
    missile.position.z -= SPEED * STEP_SECONDS;
    render(smoke);
    milliseconds += 5;
    missile.position.z -= SPEED * 0.1;
    render(smoke);
    fly(smoke, missile, 0.2);

    const along = alongPath(drawnPuffs(smoke)).sort(
      (one, other) => one - other,
    );
    const gaps = along.slice(1).map((place, index) => place - along[index]);

    // Even flight leaves them under a metre and a half apart
    expect(Math.max(...gaps)).toBeLessThan(1.5);
  });

  it("draws each missile's trail, billowing unlike the others'", () => {
    const smoke = new MissileSmoke();
    const missiles = [new Object3D(), new Object3D()];

    for (const missile of missiles) smoke.addMotor(missile);

    render(smoke);
    missiles[1].position.x = 10;
    fly(smoke, missiles[0], 0.5);

    const names = drawnPuffs(smoke).map((puff) => puff.name);

    expect(new Set(names).size).toBe(names.length);
  });

  it("lets the oldest go past the most it draws", () => {
    const smoke = new MissileSmoke({ quality: { missiles: 2, puffs: 256 } });
    const motors = [0, 1, 2].map(() => smoke.addMotor(new Object3D()));

    expect(smoke.trails).toEqual(motors.slice(1));
    expect(motors[0].burning).toBe(false);
  });

  it("never lays more puffs than a trail has room for", () => {
    const { smoke, missile } = launch({
      quality: { missiles: 1, puffs: 512 },
    });

    fly(smoke, missile, 2);
    expect(drawnPuffs(smoke).length).toBeLessThanOrEqual(512);
    expect(drawnPuffs(smoke).length).toBeGreaterThan(200);

    // Down to where it was lit: none were cut off for want of room
    expect(Math.min(...alongPath(drawnPuffs(smoke)))).toBeLessThan(20);
  });
});

describe("MissileSmoke's old smoke", () => {
  /** Puffs, and the light they stop along the trail, so long after burn-out */
  const drawnAfter = (thinningAfterSeconds: number) => {
    const { smoke, missile } = launch({ quality: { thinningAfterSeconds } });

    fly(smoke, missile, 14);

    const count = smoke.mesh.geometry.drawRange.count / 6;
    const data = smoke._puffs.image.data as Float32Array;
    let stopped = 0;

    for (let puff = 0; puff < count; puff++) {
      const first = puffTexel(puff, 0, 1);
      const flown = data[puffTexel(puff, 1, 1) + 1];

      stopped += data[first + 3] * data[first + 1] * flown;
    }

    return { count, stopped };
  };

  it("is drawn with fewer puffs that stop as much light", () => {
    const thinned = drawnAfter(6);
    const full = drawnAfter(Infinity);

    expect(thinned.count).toBeLessThan(full.count * 0.7);
    expect(thinned.stopped / full.stopped).toBeCloseTo(1, 1);
  });
});

describe("MissileSmoke's clock", () => {
  it("stands still while the game is paused", () => {
    const { smoke, missile } = launch();

    fly(smoke, missile, 0.5);

    const before = drawnPuffs(smoke);

    smoke.timeScale = 0;
    milliseconds += 5000;
    render(smoke);
    expect(drawnPuffs(smoke)).toEqual(before);
  });

  it("says how many burn, once a change", () => {
    const smoke = new MissileSmoke();
    const heard = vi.fn();

    smoke.subscribe(heard);

    const motor = smoke.addMotor(new Object3D());

    expect(heard).toHaveBeenCalledTimes(1);
    render(smoke);
    render(smoke);
    expect(heard).toHaveBeenCalledTimes(1);
    motor.cut();
    render(smoke);
    expect(smoke.state).toMatchObject({ burning: 0, trails: 1 });
  });
});

describe("MissileSmoke in the day's air", () => {
  const trailOf = (
    propellant: "aluminized" | "reducedSmoke",
    altitudeMeters: number,
  ) => {
    const smoke = new MissileSmoke({ altitudeMeters, relativeHumidity: 0.6 });
    const missile = new Object3D();
    const motor = smoke.addMotor(missile, { propellant });

    render(smoke);
    fly(smoke, missile, 3);

    // About a second and a half old
    const puffs = drawnPuffs(smoke).filter(
      (puff) => Math.abs(-puff.position.z - 1.5 * SPEED) < 60,
    );
    const mean = (key: "extinction" | "absorbed") =>
      puffs.reduce((total, puff) => total + puff[key], 0) / puffs.length;

    return {
      condenses: motor.condenses,
      extinction: mean("extinction"),
      absorbed: mean("absorbed"),
    };
  };

  it("smokes little without aluminium, low down", () => {
    const white = trailOf("aluminized", 3000);
    const faint = trailOf("reducedSmoke", 3000);

    expect(faint.condenses).toBe(false);
    expect(faint.extinction).toBeLessThan(0.05 * white.extinction);
    expect(faint.absorbed).toBeCloseTo(0.2, 2);
  });

  it("trails white whatever it burns, in the cold up high", () => {
    const low = trailOf("reducedSmoke", 3000);
    const high = trailOf("reducedSmoke", 11_500);

    expect(high.condenses).toBe(true);
    expect(high.extinction).toBeGreaterThan(5 * low.extinction);
    expect(high.absorbed).toBeLessThan(0.05);
  });

  it("reads the day from a flight, which wins over the settings", () => {
    const flight = new Flight();
    const smoke = new MissileSmoke({ altitudeMeters: 0, flight });

    flight.set({ altitudeMeters: 9_010 });
    render(smoke);

    const { temperatureKelvin } = smoke.state.air;

    expect(temperatureKelvin).toBeCloseTo(288.15 - 0.0065 * 9_000, 0);
  });
});

describe("missileSmokeSigma", () => {
  const spread = {
    nozzleSigmaMeters: 0.035,
    pushCubicMetersPerSecond: 14,
    turbulenceSquareMetersPerCubicSecond: 0,
  };

  it("starts as wide as the nozzle, and grows as the age to the third", () => {
    expect(missileSmokeSigma(0, spread)).toBeCloseTo(0.035, 9);
    expect(
      missileSmokeSigma(8, spread) / missileSmokeSigma(1, spread),
    ).toBeCloseTo(2, 2);
  });

  it("is about a metre after one second, low down", () => {
    expect(missileSmokeSigma(1, spread)).toBeGreaterThan(0.6);
    expect(missileSmokeSigma(1, spread)).toBeLessThan(1);
  });
});
