import { GLOW_BLOCK, puffTexel } from "@aeronautic/core";
import { PerspectiveCamera, Vector3 } from "three";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Countermeasures } from "../src/Countermeasures";
import { fly, lastRenderer, render } from "./flying";

afterEach(() => {
  vi.restoreAllMocks();
});

/** What is read of one puff of the smoke, as the shader does */
type Puff = {
  name: number;
  seconds: number;
  extinction: number;
  speed: number;
  position: Vector3;
  glow: number;
};

/**
 * Draw the smoke and read its puffs.
 * @param countermeasures Whose it is
 * @param camera The camera
 * @returns The puffs, from the camera
 */
const drawPuffs = (
  countermeasures: Countermeasures,
  camera: PerspectiveCamera,
): Puff[] => {
  countermeasures.smoke.onBeforeRender(
    lastRenderer(),
    { fog: null } as never,
    camera,
    null as never,
    null as never,
    null as never,
  );

  const data = countermeasures._puffs.image.data as Float32Array;
  const count = countermeasures.smoke.geometry.drawRange.count / 6;

  return Array.from({ length: count }, (_none, puff) => {
    const [written, optics, place, glow] = [0, 1, 2, GLOW_BLOCK].map((block) =>
      puffTexel(puff, block, 2),
    );

    return {
      name: data[written],
      seconds: data[written + 1],
      extinction: data[written + 3],
      speed: data[optics + 1],
      position: new Vector3().fromArray(data, place),
      glow: data[glow],
    };
  });
};

/** What is stopped by all of the smoke, m²: κ times its mass */
const stopped = (puffs: readonly Puff[]) =>
  puffs.reduce(
    (total, puff) => total + puff.extinction * puff.speed * puff.seconds,
    0,
  );

const smokeCamera = () => {
  const camera = new PerspectiveCamera(50, 1, 0.1, 10_000);

  camera.position.set(-200, 0, 300);
  camera.updateMatrixWorld();

  return camera;
};

describe("Countermeasures' smoke", () => {
  it("leaves smoke behind that lingers after the flare is out", () => {
    const countermeasures = new Countermeasures();
    const camera = smokeCamera();

    render(countermeasures, 0);
    countermeasures.release(0);
    fly(countermeasures, 1);
    expect(countermeasures.state.smoking).toBe(1);

    const puffs = drawPuffs(countermeasures, camera);

    // Many to a stretch, lit by its own flare
    expect(puffs.length).toBeGreaterThan(50);
    expect(puffs[0].glow).toBeGreaterThan(0);

    fly(countermeasures, countermeasures.burnTimeSeconds);
    expect(countermeasures.state.burning).toBe(0);
    expect(countermeasures.state.smoking).toBe(1);

    countermeasures.clear();
    expect(countermeasures.state.smoking).toBe(0);
  });

  it("holds what the grain burnt, within its quality's puffs", () => {
    const countermeasures = new Countermeasures({ quality: "low" });

    render(countermeasures, 0);
    countermeasures.release(0);
    fly(countermeasures, countermeasures.burnTimeSeconds + 0.3);
    expect(countermeasures.state.burning).toBe(0);

    const puffs = drawPuffs(countermeasures, smokeCamera());
    const {
      massKilograms,
      smokeYield,
      smokeExtinctionSquareMetersPerKilogram: extinction,
    } = countermeasures.flare;
    const burnt = massKilograms * smokeYield * extinction;

    expect(puffs.length).toBeLessThanOrEqual(countermeasures.quality.puffs);
    expect(Math.abs(stopped(puffs) / burnt - 1)).toBeLessThan(0.03);
  });
});

describe("Countermeasures' smoke as they are drawn again", () => {
  it("leaves each puff where it was as the flare flies on", () => {
    // No wake to carry them, and an aircraft held still in still air
    const countermeasures = new Countermeasures({
      massKilograms: 0,
      airspeedMetersPerSecond: 0,
    });
    const camera = smokeCamera();

    render(countermeasures, 0);
    countermeasures.release(0);
    fly(countermeasures, 0.5);

    const before = drawPuffs(countermeasures, camera);

    // A little less than from one point to the next, then well past it
    for (const seconds of [0.05, 0.4]) {
      fly(countermeasures, seconds);

      const after = new Map(
        drawPuffs(countermeasures, camera).map((puff) => [puff.name, puff]),
      );

      for (const { name, position } of before) {
        // The youngest stretch bends as its flare slows: by centimetres
        expect(after.get(name)!.position.distanceTo(position)).toBeLessThan(
          0.1,
        );
      }
    }
  });

  it("is drawn again at another quality", () => {
    const countermeasures = new Countermeasures();
    const camera = smokeCamera();
    const { material } = countermeasures.smoke;

    render(countermeasures, 0);
    countermeasures.release(0);
    fly(countermeasures, 1);

    const { length } = drawPuffs(countermeasures, camera);

    countermeasures.setQuality({ puffs: 20 });
    expect(countermeasures.smoke.material).not.toBe(material);

    const fewer = drawPuffs(countermeasures, camera);

    expect(length).toBeGreaterThan(20);
    expect(fewer.length).toBeGreaterThan(0);
    expect(fewer.length).toBeLessThanOrEqual(20);
  });
});
