import { DepthTexture, PerspectiveCamera, Scene, Texture } from "three";
import { texture } from "three/tsl";
import type { TextureNode } from "three/webgpu";
import { describe, expect, it } from "vitest";
import { createVolumeLayer } from "../src/volumeLayer";

const drawnFrame = () => ({
  color: texture(new Texture()) as unknown as TextureNode,
  depth: texture(new DepthTexture(1, 1)) as unknown as TextureNode,
});

describe("createVolumeLayer", () => {
  it("points the same backdrop at each frame it is laid over", () => {
    const layer = createVolumeLayer(new Scene(), new PerspectiveCamera());
    const { color, depth } = layer.backdrop;

    for (const drawn of [drawnFrame(), drawnFrame()]) {
      layer.composite(drawn);

      // The nodes the effects were built with, so nothing is compiled again
      expect(layer.backdrop.color).toBe(color);
      expect(color.value).toBe(drawn.color.value);
      expect(depth.value).toBe(drawn.depth.value);
    }
  });

  it("draws the volumes at the resolution asked for", () => {
    const layer = createVolumeLayer(new Scene(), new PerspectiveCamera(), {
      resolutionScale: 0.25,
    });

    expect(layer.volumePass.getResolutionScale()).toBe(0.25);
  });
});
