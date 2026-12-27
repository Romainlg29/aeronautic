import {
  advance,
  type ReconcilerRoot,
  useFrame,
  useThree,
} from "@react-three/fiber";
import { act, type ReactNode, useLayoutEffect } from "react";
import type { Camera } from "three";
import { WebGPURenderer } from "three/webgpu";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { CameraShake as Core } from "../../src/CameraShake";
import { CameraShake, useCameraShake } from "../../src/react";
import { createTestRoot } from "./createTestRoot";

let root: ReconcilerRoot<HTMLCanvasElement>;
let camera: Camera;
let shake: Core;
let drawnAt: number[];
let foundAt: number[];

const keep = (foundCamera: Camera, foundShake: Core) => {
  camera = foundCamera;
  shake = foundShake;
};

const readCamera = () => void foundAt.push(camera.position.y);

/** Reads the camera as controls would, and keeps what the test needs. */
const Rig = () => {
  const canvasCamera = useThree((state) => state.camera);
  const instance = useCameraShake();

  useLayoutEffect(() => keep(canvasCamera, instance), [canvasCamera, instance]);
  useFrame(readCamera);

  return null;
};

const mount = (children: ReactNode) =>
  act(() => {
    root.render(children);

    return Promise.resolve();
  });

beforeEach(async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);

  drawnAt = [];
  foundAt = [];
  vi.spyOn(WebGPURenderer.prototype, "render").mockImplementation(() => {
    drawnAt.push(camera.position.y);
  });

  root = await createTestRoot();
});

afterEach(async () => {
  await act(() => Promise.resolve(root.unmount()));
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("CameraShake", () => {
  it("shakes what is drawn, and nothing that moves the camera", async () => {
    await mount(
      <CameraShake flight={null}>
        <Rig />
      </CameraShake>,
    );

    const placed = camera.position.y;

    advance(0);
    drawnAt.length = 0;
    foundAt.length = 0;
    shake.jolt([0, 1, 0]);

    for (let i = 1; i <= 5; i++) advance(i * 16);

    expect(foundAt).toEqual([placed, placed, placed, placed, placed]);
    expect(drawnAt).toHaveLength(5);
    expect(drawnAt.at(-1)).not.toBe(placed);
    expect(camera.position.y).toBe(placed);
  });

  it("puts the camera back when it goes", async () => {
    await mount(
      <CameraShake flight={null}>
        <Rig />
      </CameraShake>,
    );

    const placed = camera.position.y;

    shake.jolt([0, 1, 0]);
    shake.update(0.05);
    shake.apply(camera);
    expect(camera.position.y).not.toBe(placed);

    await mount(null);
    expect(camera.position.y).toBe(placed);
  });
});
