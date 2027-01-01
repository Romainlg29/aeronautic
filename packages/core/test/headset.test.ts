import { ArrayCamera, MeshBasicMaterial, PerspectiveCamera } from "three";
import { describe, expect, it } from "vitest";
import { isHeadset, testHeadsetDepth } from "../src/headset";
import type { SceneBackdrop } from "../src/volumePass";

const page = new PerspectiveCamera();
const headset = new ArrayCamera([
  new PerspectiveCamera(),
  new PerspectiveCamera(),
]);

describe("a headset's camera", () => {
  it("is one with an eye or more", () => {
    expect(isHeadset(page)).toBe(false);
    expect(isHeadset(headset)).toBe(true);

    // Before its first pose
    expect(isHeadset(new ArrayCamera())).toBe(false);
  });

  it("alone has the depth test hide what reads the depth elsewhere", () => {
    const material = new MeshBasicMaterial({ depthTest: false });

    testHeadsetDepth(material, page);
    expect(material.depthTest).toBe(false);

    testHeadsetDepth(material, headset);
    expect(material.depthTest).toBe(true);

    // The page again, from the same material
    testHeadsetDepth(material, page);
    expect(material.depthTest).toBe(false);
  });

  it("reads a depth drawn in a pass of its own", () => {
    const material = new MeshBasicMaterial();

    testHeadsetDepth(material, headset, {} as SceneBackdrop);
    expect(material.depthTest).toBe(false);
  });
});
