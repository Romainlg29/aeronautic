import { Flight } from "@aeronautic/core";
import {
  type BufferAttribute,
  PerspectiveCamera,
  PointLight,
  Vector3,
} from "three";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Countermeasures } from "../src/Countermeasures";
import { fly, lastRenderer, render, wait } from "./flying";

/**
 * Where the burning flares are: the group is at the origin.
 * @param countermeasures Them
 * @returns Their positions
 */
const positions = (countermeasures: Countermeasures) =>
  countermeasures.flares.map((flare) => flare.position.clone());

afterEach(() => {
  vi.restoreAllMocks();
});

describe("Countermeasures let go", () => {
  it("lets a program's flares go over its seconds", () => {
    const countermeasures = new Countermeasures();

    render(countermeasures, 0);
    expect(countermeasures.fire()).toBe(8);

    render(countermeasures, 1 / 60);
    expect(countermeasures.state.burning).toBe(1);

    fly(countermeasures, 1.3);
    expect(countermeasures.state.burning).toBe(4);
    expect(countermeasures.state.pending).toBe(4);

    countermeasures.stop();
    expect(countermeasures.state.pending).toBe(0);
  });

  it("burns them out", () => {
    const countermeasures = new Countermeasures();

    render(countermeasures, 0);
    countermeasures.release();

    const outSeconds =
      countermeasures.flare.ignitionDelaySeconds +
      countermeasures.burnTimeSeconds;

    fly(countermeasures, outSeconds - 0.1);
    expect(countermeasures.state.burning).toBe(1);

    fly(countermeasures, 0.2);
    expect(countermeasures.state.burning).toBe(0);
  });

  it("lets go when pressed, long after the last frame", () => {
    const countermeasures = new Countermeasures();

    render(countermeasures, 0);

    // A tab that has stopped drawing for ten seconds
    wait(10);
    countermeasures.release();

    render(countermeasures, 1 / 60);
    expect(countermeasures.state.burning).toBe(1);
  });
});

describe("Countermeasures' state", () => {
  it("says so when what is in the air changes, and only then", () => {
    const countermeasures = new Countermeasures({ salvo: 1, burst: 1 });
    const listener = vi.fn<() => void>();

    render(countermeasures, 0);
    countermeasures.subscribe(listener);
    render(countermeasures, 1 / 60);
    expect(listener).not.toHaveBeenCalled();

    countermeasures.fire();
    expect(countermeasures.state.pending).toBe(1);
    expect(listener).toHaveBeenCalledTimes(1);

    render(countermeasures, 1 / 60);
    expect(countermeasures.state).toMatchObject({ burning: 1, pending: 0 });
    expect(listener).toHaveBeenCalledTimes(2);
  });

  it("has nothing to let go once its dispensers are off", () => {
    const countermeasures = new Countermeasures({ dispensers: [] });
    const remove = countermeasures.addDispenser({ at: [0, 0, 5] });

    expect(countermeasures.fire()).toBe(8);

    remove();
    expect(countermeasures.fire()).toBe(0);
  });
});

describe("Countermeasures in flight", () => {
  it("leaves them behind and below, the aircraft flying on", () => {
    const countermeasures = new Countermeasures();

    render(countermeasures, 0);
    countermeasures.release(0);
    fly(countermeasures, 1);

    const [flare] = positions(countermeasures);

    // Slowed by its drag, it falls back aft of the dispenser, +Z: more than
    // a few tens of metres in its first second at 250 m/s
    expect(flare.z).toBeGreaterThan(50);
    expect(flare.z).toBeLessThan(250);

    // Thrown down at 30 m/s and slowed, then falling
    expect(flare.y).toBeLessThan(-5);
  });

  it("flies with a shared flight", () => {
    const flight = new Flight();
    const countermeasures = new Countermeasures({ flight });

    flight.set({ airspeedMetersPerSecond: 0 });
    render(countermeasures, 0);
    countermeasures.release(0);
    fly(countermeasures, 1);

    // Still air, a still aircraft: it only falls, thrown down
    const [flare] = positions(countermeasures);

    expect(Math.abs(flare.z - 5)).toBeLessThan(1e-6);
    expect(flare.y).toBeLessThan(-10);
  });

  it("draws its meshes before any flare leaves, built with the scene", () => {
    const countermeasures = new Countermeasures();

    render(countermeasures, 0);

    // One triangle of no area: drawn, so its pipeline is built now and not
    // when the first flare leaves
    const glare = countermeasures.glare.geometry;

    expect(glare.drawRange.count).toBe(3);
    expect(glare.getAttribute("position").getX(2)).toBe(0);
  });
});

describe("Countermeasures' flares", () => {
  it("leaves a trail behind each flare in the airstream", () => {
    const countermeasures = new Countermeasures();
    const camera = new PerspectiveCamera(50, 1, 0.1, 10_000);

    camera.position.set(-40, 0, 50);
    camera.updateMatrixWorld();
    render(countermeasures, 0);
    countermeasures.release(0);
    fly(countermeasures, 0.25);

    const draw = () =>
      countermeasures.trail.onBeforeRender(
        lastRenderer(),
        { fog: null } as never,
        camera,
        null as never,
        null as never,
        null as never,
      );

    draw();

    const { geometry } = countermeasures.trail;
    const tail = geometry.getAttribute("flameTail");
    const length = Math.hypot(tail.getX(0), tail.getY(0), tail.getZ(0));

    // Some metres of it, back along the flare's path: it flies towards -Z
    expect(length).toBeGreaterThan(2);
    expect(length).toBeLessThan(12);
    expect(tail.getZ(0)).toBeGreaterThan(0.9 * length);
    expect(tail.getW(0)).toBeGreaterThan(0);

    fly(countermeasures, 1.5);
    draw();

    // Shorter as the flare slows
    expect(Math.hypot(tail.getX(0), tail.getY(0), tail.getZ(0))).toBeLessThan(
      length / 2,
    );

    // And nothing once it is out
    fly(countermeasures, countermeasures.burnTimeSeconds);
    draw();
    expect(tail.getW(0)).toBe(0);
  });

  it("lights the scene from its brightest", () => {
    const countermeasures = new Countermeasures({ quality: { lights: 1 } });
    const lights = countermeasures.group.children.filter(
      (child): child is PointLight => child instanceof PointLight,
    );

    expect(lights).toHaveLength(1);

    render(countermeasures, 0);
    expect(lights[0].intensity).toBe(0);

    countermeasures.release();
    render(countermeasures, 1 / 60);

    // The igniter has still to light it
    expect(lights[0].intensity).toBe(0);

    fly(countermeasures, 0.15);
    expect(lights[0].intensity).toBeGreaterThan(0);
  });

  it("burns longer high up, in thinner air", () => {
    const low = new Countermeasures({ altitudeMeters: 0 });
    const high = new Countermeasures({ altitudeMeters: 12_000 });

    // MTV's rate goes with the pressure to the 0.094: a fifth of sea
    // level's at 12 km burns 14 % slower
    expect(high.burnTimeSeconds / low.burnTimeSeconds).toBeCloseTo(
      (101_325 / 19_330) ** 0.094,
      2,
    );
  });
});

describe("Countermeasures' chaff", () => {
  it("lays chaff where it left, sinking, until it spreads too thin", () => {
    const countermeasures = new Countermeasures({
      sunIntensity: 3,
      skyIntensity: 0.1,
    });
    const camera = new PerspectiveCamera(50, 1, 0.1, 10_000);

    camera.position.set(-200, 0, 300);
    camera.updateMatrixWorld();
    render(countermeasures, 0);
    countermeasures.fire({ payload: "chaff", burst: 1, salvo: 1 });
    fly(countermeasures, 1);

    expect(countermeasures.state.burning).toBe(0);
    expect(countermeasures.state.chaffClouds).toBe(1);

    const draw = () =>
      countermeasures.clouds.onBeforeRender(
        lastRenderer(),
        { fog: null } as never,
        camera,
        null as never,
        null as never,
        null as never,
      );

    draw();

    const geometry = countermeasures.clouds.geometry;
    const depths = geometry.getAttribute("chaff");
    const positions = geometry.getAttribute("position");

    expect(geometry.drawRange.count).toBe(6);
    expect(depths.getZ(0)).toBeGreaterThan(SEEN);
    expect(geometry.getAttribute("color").getX(0)).toBeGreaterThan(0);

    // The sun's light comes by glints: so many a pixel for each unit of depth
    expect(geometry.getAttribute("glint").getX(0)).toBeGreaterThan(0);
    expect(depths.getW(0)).toBeGreaterThan(0);

    // A second at 250 m/s: the aircraft is 250 m on, the cloud behind it
    let z = 0;

    for (let corner = 0; corner < 6; corner++) z += positions.getZ(corner) / 6;

    expect(z).toBeGreaterThan(230);
    expect(z).toBeLessThan(260);

    // Spread by the turbulence past seeing, within a minute
    fly(countermeasures, 60);
    expect(countermeasures.state.chaffClouds).toBe(0);
  });
});

describe("Countermeasures' glints", () => {
  it("flashes at the sun's reflection once its fibres level out", () => {
    const countermeasures = new Countermeasures({
      sunIntensity: 3,
      sunDirection: [0, 1, 0],
    });

    render(countermeasures, 0);
    countermeasures.fire({ payload: "chaff", burst: 1, salvo: 1 });
    fly(countermeasures, 1);

    expect(countermeasures.chaffTiltRadians).toBeGreaterThan(0.01);
    expect(countermeasures.chaffTiltRadians).toBeLessThan(0.1);

    const geometry = countermeasures.clouds.geometry;
    const positions = geometry.getAttribute("position");
    const middle = new Vector3();

    // The same distance off, from straight above, the sun overhead, and from
    // the side
    const glintFrom = (offset: [number, number, number]) => {
      const camera = new PerspectiveCamera(50, 1, 0.1, 10_000);

      camera.position.copy(middle).add(new Vector3(...offset));
      camera.lookAt(middle);
      camera.updateMatrixWorld();
      countermeasures.clouds.onBeforeRender(
        lastRenderer(),
        { fog: null } as never,
        camera,
        null as never,
        null as never,
        null as never,
      );

      return geometry.getAttribute("glint").getX(0);
    };

    // Laid once to find it
    glintFrom([0, 0, 50]);

    for (let corner = 0; corner < 6; corner++) {
      middle.x += positions.getX(corner) / 6;
      middle.y += positions.getY(corner) / 6;
      middle.z += positions.getZ(corner) / 6;
    }

    const above = glintFrom([0, 100, 0]);
    const side = glintFrom([100, 0, 0]);

    expect(above).toBeGreaterThan(5 * side);
  });
});

describe("Countermeasures sent to the GPU", () => {
  it("sends the GPU only what is in the air", () => {
    const countermeasures = new Countermeasures();
    const position = countermeasures.glare.geometry.getAttribute(
      "position",
    ) as BufferAttribute;

    render(countermeasures, 0);

    const idle = position.version;

    fly(countermeasures, 0.1);
    expect(position.version).toBe(idle);

    countermeasures.release();
    render(countermeasures, 1 / 60);
    render(countermeasures, 1 / 60);

    // One flare's quad, of the many there is room for
    expect(position.version).toBeGreaterThan(idle);
    expect(position.updateRanges).toEqual([{ start: 0, count: 18 }]);
    expect(position.array.length).toBeGreaterThan(18);
  });
});

/** Thick enough to see: the thinnest smoke kept */
const SEEN = 0.02;
