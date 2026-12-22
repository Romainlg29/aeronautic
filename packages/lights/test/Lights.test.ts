import { PerspectiveCamera } from "three";
import { describe, expect, it, vi } from "vitest";
import { Lights } from "../src";

const LEFT = { side: "left", at: [-5, 0, 0] } as const;
const LANDING = { at: [0, -1, -5], onGear: true } as const;

let frame = 0;

/** What it comes to in the next frame: its state is worked out as it draws. */
const stateDrawn = (lights: Lights) => {
  const camera = new PerspectiveCamera(50, 1, 0.1, 10_000);

  camera.position.set(0, 0, 50);
  camera.updateMatrixWorld();
  lights.group.updateMatrixWorld();
  lights.glare.onBeforeRender(
    {
      info: { frame: frame++ },
      getDrawingBufferSize: (target: { set: (x: number, y: number) => void }) =>
        target.set(800, 800),
    } as never,
    { fog: null } as never,
    camera,
    null as never,
    null as never,
    null as never,
  );

  return lights.state;
};

describe("Lights", () => {
  it("lights what it is given, and what is added to it", () => {
    const lights = new Lights({ navigationLights: [LEFT] });

    expect(stateDrawn(lights).lit).toBe(1);

    const strobe = lights.addAntiCollisionLight({ at: [0, 1, 0] });

    expect(stateDrawn(lights).lit).toBe(2);

    strobe.remove();

    expect(stateDrawn(lights).lit).toBe(1);
  });

  it("switches a light and tells who listens", () => {
    const lights = new Lights();
    const light = lights.addNavigationLight(LEFT);
    const changed = vi.fn<() => void>();

    stateDrawn(lights);
    lights.subscribe(changed);
    light.on = false;

    expect(light.on).toBe(false);
    expect(stateDrawn(lights).lit).toBe(0);
    expect(changed).toHaveBeenCalledOnce();
  });

  it("holds a lamp on the gear off until the gear is down", () => {
    const lights = new Lights({ gear: 0, landingLights: [LANDING] });

    expect(stateDrawn(lights)).toEqual({ lit: 0, isGearDown: false });

    lights.setGear(1);

    expect(stateDrawn(lights)).toEqual({ lit: 1, isGearDown: true });
  });

  it("replaces its settings: one left out is back at its default", () => {
    const lights = new Lights({ gear: 0, visibilityMeters: 4000 });

    lights.setSettings({ visibilityMeters: 9000 });

    expect(lights.settings).toEqual({ visibilityMeters: 9000 });
    expect(lights.gear).toBe(1);
  });
});
