import { createRoot, type ReconcilerRoot } from "@react-three/fiber";
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { type Node, RenderPipeline, WebGPURenderer } from "three/webgpu";
import type { VolumePass } from "../../src/volumePass";
import { useVolumePass, Volumes, type VolumesProps } from "../../src/react";

// Mounted by React Three Fiber on a canvas that draws nothing: what is tested
// is what the effects are handed, and what the frame is drawn through

let root: ReconcilerRoot<HTMLCanvasElement>;
let render: ReturnType<typeof vi.spyOn>;
let seen: (VolumePass | null)[];

const Effect = () => {
  seen.push(useVolumePass());

  return null;
};

const mount = (props: VolumesProps = {}) =>
  act(() => {
    root.render(
      <Volumes {...props}>
        <Effect />
      </Volumes>,
    );

    return Promise.resolve();
  });

const lastPass = () => {
  const pass = seen.at(-1);

  if (!pass) throw new Error("the effect was given no pass");

  return pass;
};

beforeEach(async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);

  seen = [];
  render = vi
    .spyOn(RenderPipeline.prototype, "render")
    .mockImplementation(() => {});

  const canvas = {
    style: {},
    addEventListener: () => {},
    removeEventListener: () => {},
  } as unknown as HTMLCanvasElement;
  const renderer = new WebGPURenderer({ canvas });

  vi.spyOn(renderer, "init").mockResolvedValue(renderer);

  root = createRoot(canvas);
  await root.configure({
    renderer: () => renderer,
    frameloop: "never",
    size: { width: 64, height: 64, top: 0, left: 0 },
  } as never);
});

afterEach(async () => {
  await act(() => Promise.resolve(root.unmount()));
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("Volumes", () => {
  it("hands the effects inside a pass at half the resolution", async () => {
    await mount();

    expect(lastPass().volumePass.getResolutionScale()).toBe(0.5);
  });

  it("changes the resolution without another pass", async () => {
    await mount();
    const first = lastPass();

    await mount({ resolutionScale: 0.25 });

    expect(lastPass()).toBe(first);
    expect(first.volumePass.getResolutionScale()).toBe(0.25);
  });

  it("builds the frame from the pass, once, however often it renders", async () => {
    const outputNode = vi.fn<(pass: VolumePass) => Node>((pass) => pass.output);

    await mount({ outputNode: (pass) => outputNode(pass) });
    await mount({ outputNode: (pass) => outputNode(pass) });

    expect(outputNode).toHaveBeenCalledTimes(1);
    expect(outputNode).toHaveBeenCalledWith(lastPass());
  });

  it("draws the frame in place of the canvas", async () => {
    const store = await act(() => Promise.resolve(root.render(<Volumes />)));

    await act(() => Promise.resolve(store.getState().advance(16)));

    expect(render).toHaveBeenCalledTimes(1);
  });

  it("frees the pass when it goes", async () => {
    await mount();
    const freed = vi.spyOn(lastPass(), "dispose");

    await act(() => Promise.resolve(root.render(null)));

    expect(freed).toHaveBeenCalledTimes(1);
  });
});
