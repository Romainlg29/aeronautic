import { screenUV } from "three/tsl";
import { describe, expect, it } from "vitest";
import { Color, Fog, FogExp2, Scene } from "three";
import {
  createSceneFog,
  fogFactor,
  SCENE_FOG_DENSITY,
  SCENE_FOG_NONE,
  SCENE_FOG_RANGE,
  sceneColor,
  sceneDepth,
  writeSceneFog,
} from "../src/scene";

describe("sceneDepth", () => {
  it("is one node, so the depth is copied once a render", () => {
    expect(sceneDepth()).toBe(sceneDepth());
  });
});

describe("sceneColor", () => {
  it("is one node, and every sample of it copies into its texture", () => {
    const color = sceneColor();
    const sample = color.sample(screenUV) as unknown as {
      referenceNode: unknown;
    };

    expect(sceneColor()).toBe(color);
    expect(sample.referenceNode).toBe(color);
  });
});

describe("writeSceneFog", () => {
  it("writes no fog for a scene without one", () => {
    const fog = createSceneFog();

    writeSceneFog(fog, new Scene());

    expect(fog.kind.value).toBe(SCENE_FOG_NONE);
  });

  it("writes a range fog's colour and distances", () => {
    const fog = createSceneFog();
    const scene = new Scene();

    scene.fog = new Fog(0x8899aa, 100, 2000);
    writeSceneFog(fog, scene);

    expect(fog.kind.value).toBe(SCENE_FOG_RANGE);
    expect(fog.near.value).toBe(100);
    expect(fog.far.value).toBe(2000);
    expect(fog.color.value.equals(new Color(0x8899aa))).toBe(true);
  });

  it("writes a density fog, and forgets it once it is taken away", () => {
    const fog = createSceneFog();
    const scene = new Scene();

    scene.fog = new FogExp2(0xffffff, 0.002);
    writeSceneFog(fog, scene);

    expect(fog.kind.value).toBe(SCENE_FOG_DENSITY);
    expect(fog.density.value).toBe(0.002);

    scene.fog = null;
    writeSceneFog(fog, scene);

    expect(fog.kind.value).toBe(SCENE_FOG_NONE);
  });
});

describe("fogFactor", () => {
  it("is three's smoothstep between near and far", () => {
    const fog = new Fog(0, 100, 300);

    expect(fogFactor(fog, 50)).toBe(0);
    expect(fogFactor(fog, 200)).toBeCloseTo(0.5, 12);
    expect(fogFactor(fog, 400)).toBe(1);
  });

  it("is three's squared exponential for a density fog", () => {
    // 1 - e^-(ρd)²: at ρd = 1, 1 - 1/e
    expect(fogFactor(new FogExp2(0, 0.01), 100)).toBeCloseTo(
      1 - 1 / Math.E,
      12,
    );
  });

  it("is nothing without fog", () => {
    expect(fogFactor(null, 1e6)).toBe(0);
  });
});
