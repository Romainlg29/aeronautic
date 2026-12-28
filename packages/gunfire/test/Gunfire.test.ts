import { effectClock, Flight } from "@aeronautic/core";
import { Group, PerspectiveCamera, PointLight, Vector3 } from "three";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Gunfire } from "../src/Gunfire";
import type { LineMesh } from "../src/gunMeshes";
import { tracerPath } from "../src/tracer";

const camera = new PerspectiveCamera(50, 1, 0.1, 10_000);

camera.position.set(0, 0, 50);
camera.updateMatrixWorld();

let nowMilliseconds = 0;
let frame = 0;

/** Draw both of a gun's own meshes once, a while after the last frame. */
const render = (gunfire: Gunfire, deltaSeconds: number) => {
  nowMilliseconds += deltaSeconds * 1000;
  vi.spyOn(performance, "now").mockReturnValue(nowMilliseconds);
  gunfire.group.updateMatrixWorld();
  frame++;

  for (const mesh of [gunfire.smoke, gunfire.light]) {
    mesh.onBeforeRender(
      {
        info: { frame },
        getDrawingBufferSize: (target: Vector3) => target.set(800, 800, 0),
      } as never,
      { fog: null } as never,
      camera,
      null as never,
      null as never,
      null as never,
    );
  }
};

const fly = (gunfire: Gunfire, seconds: number) => {
  const frames = Math.round(seconds * 60);

  for (let index = 0; index < frames; index++) render(gunfire, 1 / 60);
};

/** One of a mesh's lines: where it ends in the world, and its amount. */
const lineOf = (mesh: LineMesh, index: number) => {
  const end = mesh.geometry.getAttribute("lineEnd");

  return {
    end: new Vector3()
      .fromBufferAttribute(end as never, index)
      .applyMatrix4(camera.matrixWorld),
    amount: mesh.geometry.getAttribute("lineLight").getW(index),
  };
};

const lightOf = (gunfire: Gunfire) =>
  gunfire.group.children.find((child) => child instanceof PointLight)!;

afterEach(() => vi.restoreAllMocks());

describe("the trigger", () => {
  it("fires at its rate, whatever the frames, one round in five a tracer", () => {
    const counts = [1 / 60, 1 / 24].map((delta) => {
      const gunfire = new Gunfire({
        roundsPerMinute: 1500,
        tracerEvery: 5,
        tracerSeconds: 10,
      });

      render(gunfire, 0);
      gunfire.start();
      for (let time = 0; time < 2 - 1e-9; time += delta) render(gunfire, delta);

      return gunfire.state.tracers;
    });

    // 50 rounds in two seconds, the first at once
    for (const count of counts) expect(Math.abs(count - 10)).toBeLessThan(2);
  });

  it("stops after a burst, and its tracers burn out", () => {
    const gunfire = new Gunfire({ tracerEvery: 1, tracerSeconds: 1 });

    render(gunfire, 0);
    gunfire.burst(7);
    expect(gunfire.state.firing).toBe(true);
    fly(gunfire, 0.5);
    expect(gunfire.state).toMatchObject({ firing: false, tracers: 7 });
    fly(gunfire, 1);
    expect(gunfire.state.tracers).toBe(0);
  });

  it("does not fire a backlog after a tab was left", () => {
    const gunfire = new Gunfire({
      roundsPerMinute: 600,
      tracerEvery: 1,
      tracerSeconds: 1000,
    });

    render(gunfire, 0);
    gunfire.start();
    render(gunfire, 60);
    expect(gunfire.state.tracers).toBeLessThanOrEqual(3);
  });
});

describe("the aim", () => {
  it("fires ahead, from where the muzzle is", () => {
    const gunfire = new Gunfire({
      muzzles: [{ at: [2, 0, -3] }],
      dispersionRadians: 0,
      tracerEvery: 1,
    });

    render(gunfire, 0);
    gunfire.burst(1);
    fly(gunfire, 0.1);

    const { end } = lineOf(gunfire.light, 0);

    expect(end.x).toBeCloseTo(2, 2);
    expect(end.z).toBeLessThan(-80);
    expect(end.z).toBeGreaterThan(-110);
  });

  it("fires where the aircraft points from a node turned another way", () => {
    const node = new Group();
    const gunfire = new Gunfire({
      muzzles: [{ at: node }],
      dispersionRadians: 0,
      tracerEvery: 1,
    });

    node.rotation.y = 1;
    gunfire.group.add(node);
    render(gunfire, 0);
    gunfire.burst(1);
    fly(gunfire, 0.1);
    expect(Math.abs(lineOf(gunfire.light, 0).end.x)).toBeLessThan(1e-3);
  });
});

describe("a tracer's streak", () => {
  const streakAt = (timeScale: number) => {
    const gunfire = new Gunfire({
      timeScale,
      tracerEvery: 1,
      dispersionRadians: 0,
      shutterSeconds: 0.01,
      flashCandelas: 0,
    });

    render(gunfire, 0);
    gunfire.burst(1);
    render(gunfire, 0.05 / timeScale);

    return gunfire;
  };
  const lengthOf = ({ light: { geometry } }: Gunfire) =>
    new Vector3()
      .fromBufferAttribute(geometry.getAttribute("lineStart") as never, 0)
      .distanceTo(
        new Vector3().fromBufferAttribute(
          geometry.getAttribute("lineEnd") as never,
          0,
        ),
      );

  it("is what the shutter saw: shorter in slow motion", () => {
    expect(lengthOf(streakAt(1))).toBeCloseTo(10, 0);
    expect(lengthOf(streakAt(0.1))).toBeCloseTo(1, 1);
  });

  it("stays as it was while the clock is held", () => {
    const gunfire = streakAt(1);
    const before = lengthOf(gunfire);

    gunfire.timeScale = 0;
    render(gunfire, 1);
    expect(lengthOf(gunfire)).toBeCloseTo(before);
  });
});

describe("stopRound", () => {
  const strafe = (tracerEvery: number) => {
    let hits = 0;
    const gunfire = new Gunfire({
      tracerEvery,
      airspeedMetersPerSecond: 0,
      stopRound: (from, to) => {
        const isHit = from.z >= -300 && to.z < -300;

        if (isHit) hits++;

        return isHit;
      },
    });

    render(gunfire, 0);
    gunfire.burst(20);
    fly(gunfire, 0.2);

    const { tracers } = gunfire.state;

    fly(gunfire, 1.5);

    return { hits, tracers };
  };

  it("is asked about every round, glowing or not", () => {
    expect(strafe(5)).toEqual({ hits: 20, tracers: 2 });
    expect(strafe(0)).toEqual({ hits: 20, tracers: 0 });
  });
});

describe("the flash", () => {
  it("lights the scene in step with its flash", () => {
    const gunfire = new Gunfire({ roundsPerMinute: 60, flashSeconds: 0.01 });

    render(gunfire, 0);
    gunfire.burst(1);
    render(gunfire, 0.005);
    expect((lightOf(gunfire) as PointLight).intensity).toBeGreaterThan(0);
    render(gunfire, 0.005);
    render(gunfire, 0.05);
    expect((lightOf(gunfire) as PointLight).intensity).toBe(0);
  });

  it("gives a flash the same light over a second at any frame rate", () => {
    const totals = [1 / 30, 1 / 144].map((delta) => {
      const gunfire = new Gunfire({ tracerEvery: 0 });
      let total = 0;

      render(gunfire, 0);
      gunfire.start();

      for (let time = 0; time < 1; time += delta) {
        render(gunfire, delta);
        total += (lightOf(gunfire) as PointLight).intensity * delta;
      }

      return total;
    });

    expect(totals[1] / totals[0]).toBeCloseTo(1, 1);
  });
});

describe("among the other effects", () => {
  it("is sorted from its smoke, which a wind of flight takes back", () => {
    const gunfire = new Gunfire({ airspeedMetersPerSecond: 200 });
    const middle = () =>
      gunfire.smoke.localToWorld(
        gunfire.smoke.geometry.boundingSphere!.center.clone(),
      ).z;

    render(gunfire, 0);
    gunfire.group.updateMatrixWorld();

    const before = middle();

    gunfire.start();
    fly(gunfire, 0.2);
    gunfire.group.updateMatrixWorld();
    expect(middle()).toBeGreaterThan(before + 2);
    expect(gunfire.light.geometry.boundingSphere!.center).toEqual(
      gunfire.smoke.geometry.boundingSphere!.center,
    );
  });

  it("holds with the clock they share", () => {
    const gunfire = new Gunfire({ tracerSeconds: 0.5 });

    render(gunfire, 0);
    gunfire.burst(5);
    fly(gunfire, 0.2);

    const { tracers } = gunfire.state;

    try {
      effectClock.timeScale = 0;
      fly(gunfire, 5);
    } finally {
      effectClock.timeScale = 1;
    }

    expect(tracers).toBeGreaterThan(0);
    expect(gunfire.state.tracers).toBe(tracers);
  });
});

describe("the smoke, the flight and the quality", () => {
  it("leaves its smoke behind, in as much of it as it fired", () => {
    const gunfire = new Gunfire({
      airspeedMetersPerSecond: 200,
      smokeSquareMetersPerSecond: 60,
      visibilityMeters: 1e9,
      altitudeMeters: 40_000,
    });

    render(gunfire, 0);
    gunfire.start();
    fly(gunfire, 1);
    gunfire.stop();
    render(gunfire, 0);

    const lines = gunfire.smoke.geometry.instanceCount;
    let total = 0;

    for (let index = 0; index < lines; index++) {
      total += lineOf(gunfire.smoke, index).amount;
    }

    expect(total).toBeGreaterThan(55);
    expect(total).toBeLessThan(61);
    // The first of it is a second of flight behind
    expect(lineOf(gunfire.smoke, 0).end.z).toBeGreaterThan(170);
  });

  it("reads the shared flight over its settings", () => {
    const flight = new Flight({ airspeedMetersPerSecond: 100 });
    const gunfire = new Gunfire({ flight, airspeedMetersPerSecond: 300 });

    render(gunfire, 0);
    expect(gunfire._velocity.length()).toBeCloseTo(100);
    gunfire.setSettings({ airspeedMetersPerSecond: 50 });
    render(gunfire, 0.01);
    expect(gunfire._velocity.length()).toBeCloseTo(100);
  });

  it("keeps no more than its quality allows, and clears", () => {
    const gunfire = new Gunfire({
      tracerEvery: 1,
      quality: { tracers: 8, smoke: 4 },
    });

    render(gunfire, 0);
    gunfire.start();
    fly(gunfire, 1);
    expect(gunfire.state.tracers).toBe(8);
    expect(gunfire.smoke.geometry.instanceCount).toBe(4);
    gunfire.setQuality({ tracers: 2, smoke: 2 });
    fly(gunfire, 0.2);
    expect(gunfire.state.tracers).toBe(2);
    gunfire.clear();
    expect(gunfire.state).toEqual({
      firing: false,
      tracers: 0,
      smoking: false,
    });
  });
});

describe("tracerPath", () => {
  it("halves its speed when it says, and falls", () => {
    const velocity = new Vector3(0, 0, -1000);
    const at = (age: number) => tracerPath(velocity, 2, age, new Vector3());
    const speed = (at(2.001).z - at(1.999).z) / -0.002;

    expect(speed).toBeCloseTo(500, 0);
    expect(at(2).y).toBeCloseTo(-19.6, 1);
  });
});
