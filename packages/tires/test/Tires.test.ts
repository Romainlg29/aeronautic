import { Flight } from "@aeronautic/core";
import { Fog, PerspectiveCamera, Plane, Vector3 } from "three";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Tires, type Tire, type TiresOptions } from "../src";

let nowMilliseconds = 0;
let frame = 0;

const camera = new PerspectiveCamera(50, 1, 0.1, 10_000);

const render = (tires: Tires, deltaSeconds: number, fog: Fog | null = null) => {
  nowMilliseconds += deltaSeconds * 1000;
  tires.group.updateMatrixWorld();
  tires.mesh.onBeforeRender(
    { info: { frame: frame++ } } as never,
    { fog } as never,
    camera,
    null as never,
    null as never,
    null as never,
  );
};

const SPEED = 70;
const RADIUS = 0.38;

/**
 * Fly level, or down, for a while.
 * @param tires Them
 * @param seconds How long
 * @param sink How fast it comes down, until it stands on its wheels
 * @param rate Frames a second
 */
const fly = (tires: Tires, seconds: number, sink = 0, rate = 60) => {
  const steps = Math.round(seconds * rate);

  for (let step = 0; step < steps; step++) {
    const { position } = tires.group;

    position.z -= SPEED / rate;
    position.y = Math.max(position.y - sink / rate, 0);
    render(tires, 1 / rate);
  }
};

/** One tire, a metre up, seen for two frames already. */
const approach = (options: TiresOptions = {}, tire: Partial<Tire> = {}) => {
  const tires = new Tires({
    tires: [{ at: [0, RADIUS, 0], ...tire }],
    ...options,
  });

  tires.group.position.y = 1;
  render(tires, 0);
  fly(tires, 0.1);

  return tires;
};

/** The light everything in the air stops, over its clumps: what was made. */
const sections = (tires: Tires) => {
  const { sections: all, kinds, used } = tires._puffs;
  const total = [0, 0, 0];

  for (let puff = 0; puff < used; puff++) total[kinds[puff]] += all[puff];

  return { smoke: total[0], mist: total[1], drops: total[2] };
};

const drawn = (tires: Tires) => tires.mesh.geometry.instanceCount;

beforeEach(() => {
  vi.spyOn(performance, "now").mockImplementation(() => nowMilliseconds);
  vi.spyOn(Math, "random").mockReturnValue(0.5);
  camera.position.set(-30, 5, 0);
  camera.lookAt(0, 0, 0);
  camera.updateMatrixWorld();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("A touchdown", () => {
  it("smokes once, while the wheel spins up, then rolls clean", () => {
    const tires = approach();

    expect(sections(tires).smoke).toBe(0);
    expect(tires.state.tiresOnGround).toBe(0);

    fly(tires, 0.8, 2);
    expect(tires.state).toEqual({
      tiresOnGround: 1,
      touchdowns: 1,
      isHydroplaning: false,
    });

    const born = tires._puffs.used;

    expect(born).toBeGreaterThan(5);
    fly(tires, 1);
    expect(tires._puffs.used).toBe(born);
  });

  it("makes the same smoke at any frame rate", () => {
    const smokeAt = (rate: number) => {
      const tires = approach();

      fly(tires, 0.8, 2, rate);

      return sections(tires).smoke;
    };

    // ½ (I / r²) V² of heat: 23 kg at 70 m/s
    expect(smokeAt(30)).toBeCloseTo(smokeAt(144), 3);
    expect(smokeAt(60)).toBeGreaterThan(1);
  });

  it("makes less on the second bounce, the wheel still turning", () => {
    const tires = approach();

    fly(tires, 0.8, 2);

    const first = sections(tires).smoke;

    tires.group.position.y = 0.5;
    fly(tires, 0.1);
    fly(tires, 0.5, 2);

    expect(tires.state.touchdowns).toBe(2);
    expect(sections(tires).smoke - first).toBeLessThan(first / 100);
  });
});

describe("A touchdown the app's physics steps", () => {
  /** The frames at 144 Hz, the aircraft moved at another rate. */
  const step = (tires: Tires, seconds: number, rate: number) => {
    const { position } = tires.group;
    const start = position.z;
    const frames = Math.round(seconds * 144);

    for (let index = 1; index <= frames; index++) {
      const time = Math.floor((index / 144) * rate + 1e-6) / rate;

      position.z = start - SPEED * time;
      position.y = Math.max(1 - 2 * time, 0);
      render(tires, 1 / 144);
    }
  };

  it("smokes once, as much as one moved every frame", () => {
    const smooth = approach();

    fly(smooth, 0.8, 2, 144);

    for (const rate of [30, 50, 60]) {
      const tires = approach();

      step(tires, 0.8, rate);

      const { smoke } = sections(tires);

      expect(smoke / sections(smooth).smoke).toBeGreaterThan(0.8);
      expect(smoke / sections(smooth).smoke).toBeLessThan(1.2);
      step(tires, 3, rate);
      expect(sections(tires).smoke).toBe(smoke);
    }
  });

  it("does not smoke again after the aircraft was held still", () => {
    const tires = approach();

    fly(tires, 0.8, 2);

    const { smoke } = sections(tires);

    for (let index = 0; index < 60; index++) render(tires, 1 / 60);
    fly(tires, 1);
    expect(sections(tires).smoke).toBe(smoke);
    expect(tires.state.touchdowns).toBe(1);
  });

  it("throws the same water", () => {
    const smooth = approach({ waterDepthMeters: 1e-3 });
    const stepped = approach({ waterDepthMeters: 1e-3 });

    fly(smooth, 1.5, 2, 144);
    step(stepped, 1.5, 60);
    expect(sections(stepped).drops / sections(smooth).drops).toBeCloseTo(1, 1);
  });
});

describe("What counts as a touchdown", () => {
  it("is not one for an aircraft that starts on its wheels", () => {
    const tires = new Tires({ tires: [{ at: [0, RADIUS, 0] }] });

    render(tires, 0);
    fly(tires, 0.5);

    expect(tires.state).toMatchObject({ tiresOnGround: 1, touchdowns: 0 });
    expect(sections(tires).smoke).toBe(0);
  });

  it("is not one for an aircraft put somewhere else", () => {
    const tires = approach();

    fly(tires, 0.8, 2);

    const { used } = tires._puffs;

    tires.group.position.set(5000, 0, 0);
    render(tires, 1 / 60);
    fly(tires, 0.2);

    expect(tires._puffs.used).toBe(used);
    expect(tires.state.touchdowns).toBe(1);
  });

  it("comes when the app says so, wherever the ground is", () => {
    const tire: Tire = { at: [0, 100, 0], isOnGround: false };
    const tires = new Tires({ tires: [tire] });

    render(tires, 0);
    fly(tires, 0.1);
    tire.isOnGround = true;
    fly(tires, 0.5);

    expect(tires.state.touchdowns).toBe(1);
    expect(tires._puffs.origins[1]).toBeCloseTo(100 - RADIUS);
  });

  it("finds a runway higher up", () => {
    const touchdowns = [0, 0.5].map((groundY) => {
      const tires = approach({ groundY });

      fly(tires, 0.35, 2);

      return tires.state.touchdowns;
    });

    expect(touchdowns).toEqual([0, 1]);
  });

  it("finds a runway that is not level", () => {
    const ground = new Plane(new Vector3(0.1, 1, 0).normalize(), 0);
    const tires = approach({ ground });

    fly(tires, 0.8, 2);
    expect(tires.state.touchdowns).toBe(1);
  });
});

describe("A wet runway", () => {
  it("throws water both ways as long as it rolls, and does not smoke", () => {
    const tires = approach({ waterDepthMeters: 1e-3 });

    fly(tires, 0.8, 2);

    const { smoke, drops } = sections(tires);

    expect(smoke).toBe(0);
    expect(drops).toBeGreaterThan(0);

    const { directions, kinds, used } = tires._puffs;
    let left = 0;
    let right = 0;

    for (let puff = 0; puff < used; puff++) {
      if (kinds[puff] !== 2) continue;
      if (directions[puff * 3] < 0) left++;
      else right++;
    }

    expect(left).toBe(right);
  });

  it("holds the wheel off the runway while it hydroplanes", () => {
    const tires = approach({ waterDepthMeters: 3e-3 });

    fly(tires, 0.6, 2);
    expect(tires.state.isHydroplaning).toBe(true);
    fly(tires, 5);
    expect(tires.state.isHydroplaning).toBe(false);
  });

  it("clears once the aircraft has gone", () => {
    const tires = approach({ waterDepthMeters: 1e-3 });

    fly(tires, 0.8, 2);
    expect(drawn(tires)).toBeGreaterThan(10);

    tires.group.position.y = 50;
    fly(tires, 40);
    expect(drawn(tires)).toBe(1);
    expect(tires._attributes[1][3]).toBe(0);
  });
});

describe("What is drawn", () => {
  it("is laid from the farthest to the nearest", () => {
    const tires = approach({ waterDepthMeters: 1e-3 });

    fly(tires, 1, 2);

    const [places] = tires._attributes;

    for (let slot = 1; slot < drawn(tires); slot++) {
      expect(places[slot * 4 + 2]).toBeGreaterThanOrEqual(
        places[slot * 4 - 2] - 2e-3,
      );
    }
  });

  it("goes with the wind", () => {
    const meanX = (windMetersPerSecond: [number, number, number]) => {
      const tires = approach({ windMetersPerSecond });

      fly(tires, 0.6, 2);
      tires.group.position.y = 50;
      camera.position.set(0, 5, 0);
      camera.rotation.set(0, 0, 0);
      camera.updateMatrixWorld();
      fly(tires, 2);

      const [places] = tires._attributes;
      let sum = 0;

      for (let slot = 0; slot < drawn(tires); slot++) sum += places[slot * 4];

      return sum / drawn(tires);
    };

    expect(meanX([5, 0, 0]) - meanX([0, 0, 0])).toBeCloseTo(
      // Down half a second into the 0.6 s, then two more
      5 * 2.1,
      0,
    );
  });

  it("fades into the scene's fog", () => {
    const tires = approach({ waterDepthMeters: 1e-3 });

    fly(tires, 0.8, 2);
    render(tires, 1 / 60, new Fog(0xff0000, 0.1, 1));

    const [, sun, sky] = tires._attributes;

    expect(sun[0]).toBeCloseTo(0);
    expect(sky[0]).toBeCloseTo(1);
    expect(sky[1]).toBeCloseTo(0);
  });

  it("keeps to the puffs its quality allows", () => {
    const tires = approach({
      waterDepthMeters: 1e-3,
      quality: { puffs: 64 },
    });

    fly(tires, 1.5, 2);
    expect(drawn(tires)).toBeLessThanOrEqual(64);

    tires.setQuality("low");
    expect(tires._puffs.capacity).toBe(768);
    expect(tires._puffs.used).toBe(0);
  });
});

describe("Tires' settings", () => {
  it("replaces them all", () => {
    const tires = new Tires({ waterDepthMeters: 3e-3, skyIntensity: 2 });

    tires.setSettings({ skyIntensity: 3 });
    expect(tires.settings).toEqual({ skyIntensity: 3 });
    expect(tires._runway.waterDepthMeters).toBe(0);
  });

  it("reads the air's density from the flight", () => {
    const flight = new Flight({ altitudeMeters: 4000 });
    const tires = new Tires({ flight });

    render(tires, 0);
    expect(tires._densityKilogramsPerCubicMeter).toBe(
      flight.values.densityKilogramsPerCubicMeter,
    );

    tires.flight = null;
    render(tires, 0);
    expect(tires._densityKilogramsPerCubicMeter).toBeCloseTo(1.22, 1);
  });

  it("takes a tire off, and says when its state changes", () => {
    const tires = new Tires({ tires: [] });
    const remove = tires.addTire({ at: [0, RADIUS, 0] });
    const heard = vi.fn<() => void>();

    tires.subscribe(heard);
    render(tires, 0);
    fly(tires, 0.2);
    expect(heard).toHaveBeenCalledTimes(1);

    remove();
    fly(tires, 0.1);
    expect(tires.state.tiresOnGround).toBe(0);
    expect(tires.tires).toHaveLength(0);
  });
});
