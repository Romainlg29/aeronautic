import { type Object3D, PerspectiveCamera, Scene } from "three";
import { vi } from "vitest";

/** Four floats of a puff's first attribute: its view space centre and radius. */
type Laid = { x: number; y: number; z: number; radius: number };

/** Draws an effect frame by frame, on a clock moved by hand. */
export const createStage = () => {
  let nowMilliseconds = 0;
  let frame = 0;
  const camera = new PerspectiveCamera(50, 1, 0.1, 10_000);

  camera.position.set(0, 0, 100);
  camera.updateMatrixWorld();

  const clock = vi
    .spyOn(performance, "now")
    .mockImplementation(() => nowMilliseconds);

  const render = (
    { group, mesh }: { group: Object3D; mesh: Object3D },
    deltaSeconds: number,
  ) => {
    nowMilliseconds += deltaSeconds * 1000;
    group.updateMatrixWorld();
    mesh.onBeforeRender(
      { info: { frame: frame++ } } as never,
      new Scene(),
      camera,
      null as never,
      null as never,
      null as never,
    );
  };

  return {
    camera,
    render,
    restore: () => clock.mockRestore(),

    /** In frames of a sixtieth of a second. */
    run: (effect: { group: Object3D; mesh: Object3D }, seconds: number) => {
      for (let left = Math.round(seconds * 60); left > 0; left--) {
        render(effect, 1 / 60);
      }
    },
  };
};

/** The puffs an effect drew last, in the order they were drawn. */
export const laidPuffs = (mesh: Object3D): Laid[] => {
  const { geometry } = mesh as unknown as {
    geometry: {
      instanceCount: number;
      getAttribute: (name: string) => { array: Float32Array };
    };
  };
  const { array } = geometry.getAttribute("puffCenter");

  return Array.from({ length: geometry.instanceCount }, (_puff, index) => ({
    x: array[index * 4],
    y: array[index * 4 + 1],
    z: array[index * 4 + 2],
    radius: array[index * 4 + 3],
  })).filter(({ radius }) => radius > 0);
};
