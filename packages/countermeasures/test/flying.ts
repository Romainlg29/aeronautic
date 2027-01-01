import { PerspectiveCamera, type Vector2 } from "three";
import { vi } from "vitest";
import type { Countermeasures } from "../src/Countermeasures";

/** The clock and the frames drawn, shared by a file's tests */
let nowMilliseconds = 0;
let frame = 0;

/**
 * What the meshes read of the renderer, on the frame last drawn.
 * @returns It
 */
export const lastRenderer = () =>
  ({
    info: { frame: frame - 1 },
    getDrawingBufferSize: (target: Vector2) => target.set(800, 800),
  }) as never;

/**
 * Let time pass with no frame drawn.
 * @param seconds How long
 */
export const wait = (seconds: number) => {
  nowMilliseconds += seconds * 1000;
  vi.spyOn(performance, "now").mockReturnValue(nowMilliseconds);
};

/**
 * Draw a frame a while after the last.
 * @param countermeasures What to draw
 * @param deltaSeconds How long after, seconds
 * @param camera What it is drawn from
 */
export const render = (
  countermeasures: Countermeasures,
  deltaSeconds: number,
  camera = new PerspectiveCamera(50, 1, 0.1, 10_000),
) => {
  wait(deltaSeconds);
  frame++;
  camera.position.set(0, 0, 50);
  camera.updateMatrixWorld();

  countermeasures.group.updateMatrixWorld();
  countermeasures.glare.onBeforeRender(
    lastRenderer(),
    { fog: null } as never,
    camera,
    null as never,
    null as never,
    null as never,
  );
};

/**
 * Fly a while in frames of a sixtieth of a second.
 * @param countermeasures What to fly
 * @param seconds How long
 */
export const fly = (countermeasures: Countermeasures, seconds: number) => {
  for (let elapsed = 0; elapsed < seconds - 1e-9; elapsed += 1 / 60) {
    render(countermeasures, 1 / 60);
  }
};
