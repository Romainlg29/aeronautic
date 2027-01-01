import { Object3D, PerspectiveCamera, Scene } from "three";
import type { NodeFrame } from "three/webgpu";
import { describe, expect, it } from "vitest";
import { AfterburnerBatch } from "../src/AfterburnerBatch";

const camera = new PerspectiveCamera();

/** Asks for the lights as three does while it draws a frame. */
const light = (batch: AfterburnerBatch, frameId: number) => {
  batch.mesh.parent?.updateMatrixWorld();

  for (const plume of batch.lights) {
    plume._place({ frameId, camera } as unknown as NodeFrame);
  }
};

const engineAt = (scene: Object3D, x: number, y = 0) => {
  const engine = new Object3D();

  engine.position.set(x, y, 0);
  scene.add(engine);

  return engine;
};

/** A batch in a scene, with an engine at each place. */
const fly = (
  places: number[],
  options: ConstructorParameters<typeof AfterburnerBatch>[0] = {},
) => {
  const scene = new Scene();
  const batch = new AfterburnerBatch({ preset: "afterburner", ...options });
  const engines = places.map((x) => engineAt(scene, x));

  scene.add(batch.mesh);
  for (const object of engines) batch.add({ object });

  return { scene, batch, engines };
};

describe("the plumes' lights", () => {
  it("are as many as the quality says, once there is a nozzle", () => {
    const batch = new AfterburnerBatch();

    expect(batch.lights).toHaveLength(0);
    batch.add();
    expect(batch.lights).toHaveLength(1);
    batch.setQuality("ultra");
    expect(batch.lights).toHaveLength(2);
    batch.setQuality("low");
    expect(batch.lights).toHaveLength(0);
  });

  it("stay when the last nozzle goes, at no intensity", () => {
    const { batch } = fly([0]);
    const [plume] = batch.lights;

    light(batch, 1);
    expect(plume.intensity).toBeGreaterThan(0);

    batch.nozzles[0].remove();
    light(batch, 2);
    expect(batch.lights).toEqual([plume]);
    expect(plume.intensity).toBe(0);
  });

  it("share one between engines side by side, as bright as both", () => {
    const one = fly([0]);
    const two = fly([-0.5, 0.5]);

    light(one.batch, 1);
    light(two.batch, 1);

    expect(two.batch.lights[0].intensity).toBeCloseTo(
      one.batch.lights[0].intensity * 2,
    );
    expect(two.batch.lights[0]._center.x).toBeCloseTo(0);
    expect(Math.abs(two.batch.lights[0]._side.x)).toBeCloseTo(0.5);
    expect(one.batch.lights[0]._side.length()).toBeCloseTo(0);
    expect(two.batch.lights[0]._center.z).toBeGreaterThan(1);
  });

  it("go to the nearest aircraft first, one each", () => {
    const { batch } = fly([500, 40], { quality: "ultra" });

    light(batch, 1);
    expect(batch.lights.map((plume) => Math.round(plume._center.x))).toEqual([
      40, 500,
    ]);
  });

  it("are where the nozzle is in the very frame drawn", () => {
    const { batch, engines } = fly([0]);

    light(batch, 1);
    engines[0].position.x = 6_000_000;
    light(batch, 2);
    expect(batch.lights[0]._center.x).toBe(6_000_000);
  });
});

describe("what the plumes' lights follow", () => {
  it("follow the exposure and the throttle", () => {
    const { batch } = fly([0], { responseSeconds: 0 });
    const [plume] = batch.lights;

    light(batch, 1);

    const full = plume.intensity;
    const { exposure } = batch.profile;

    batch.setSettings({ ...batch.settings, exposure: exposure * 2 });
    light(batch, 2);
    expect(plume.intensity).toBeCloseTo(full * 2);

    batch.nozzles[0].throttle = 0.9;
    light(batch, 3);
    expect(plume.intensity).toBeLessThan(full * 1e-3);
  });

  it("add up two plumes a frame at most, and all in the end", () => {
    const { batch } = fly([0, 0.1, 0.2, 0.3, 0.4]);
    const [plume] = batch.lights;

    light(batch, 1);

    const first = plume.intensity;

    light(batch, 2);
    light(batch, 3);
    expect(plume.intensity / first).toBeCloseTo(2.5);
  });

  it("hang in the nozzles' scene when the mesh is in a pass's own", () => {
    const { scene, batch } = fly([0]);
    const [plume] = batch.lights;

    expect(plume.parent).toBe(batch.mesh);

    new Scene().add(batch.mesh);
    batch._lights.hang();
    expect(plume.parent).toBe(scene);

    batch.dispose();
    expect(plume.parent).toBeNull();
  });
});
