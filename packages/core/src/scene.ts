import type { FloatNode } from "./nodeTypes";
import { Color, type Fog, type FogExp2, type Object3D } from "three";
import {
  Fn,
  cameraFar,
  cameraNear,
  exp,
  float,
  logarithmicDepthToViewZ,
  perspectiveDepthToViewZ,
  select,
  smoothstep,
  uniform,
  viewportDepthTexture,
  viewportTexture,
} from "three/tsl";
import type { TextureNode, UniformNode } from "three/webgpu";

// What every effect reads of the scene it is drawn into: its depth and its fog
// Each `viewportDepthTexture()` copies the whole depth buffer once a render, so
// every effect reads this one

let sharedDepth: TextureNode | null = null;

/**
 * The opaque scene's depth, as the frame being drawn has it: one node every
 * effect shares, so the depth buffer is copied once a render.
 * @returns The depth texture node
 * @example
 * ```tsx
 * import { sceneDepth } from "@aeronautic/core";
 * import { screenUV } from "three/tsl";
 *
 * const depth = sceneDepth().sample(screenUV);
 *
 * console.log(depth);
 * ```
 */
export const sceneDepth = (): TextureNode => {
  sharedDepth ??= viewportDepthTexture() as unknown as TextureNode;

  return sharedDepth;
};

let sharedColor: TextureNode | null = null;

/**
 * What the opaque scene looks like, as the frame being drawn has it: one node
 * every effect samples, with `.sample(uv)`, so it is copied once a render.
 *
 * Not three's `viewportSharedTexture`, which copies the frame again for each
 * node made of it.
 * @returns The colour texture node
 * @example
 * ```tsx
 * import { sceneColor } from "@aeronautic/core";
 * import { screenUV } from "three/tsl";
 *
 * const behind = sceneColor().sample(screenUV).rgb;
 *
 * console.log(behind);
 * ```
 */
export const sceneColor = (): TextureNode => {
  sharedColor ??= viewportTexture() as unknown as TextureNode;

  return sharedColor;
};

/**
 * How far in front of the camera the opaque scene sits, in view space.
 * Negative, as view space depth is; reads the sky as the far plane.
 * @param depth A depth texture drawn in a pass of its own, sampled at the
 *   pixel. Left out, the frame's own, through `sceneDepth`
 * @returns The view space depth
 * @example
 * ```tsx
 * import { sceneViewZ } from "@aeronautic/core";
 * import { MeshBasicNodeMaterial } from "three/webgpu";
 * import { positionView } from "three/tsl";
 *
 * const material = new MeshBasicNodeMaterial();
 *
 * material.opacityNode = positionView.z.sub(sceneViewZ()).clamp(0, 1);
 * ```
 */
export const sceneViewZ = (depth?: TextureNode): FloatNode =>
  (
    Fn((builder: { renderer: { logarithmicDepthBuffer: boolean } }) => {
      const stored = (depth ?? sceneDepth()).x as unknown as FloatNode;

      return builder.renderer.logarithmicDepthBuffer
        ? logarithmicDepthToViewZ(stored, cameraNear, cameraFar)
        : perspectiveDepthToViewZ(stored, cameraNear, cameraFar);
    }) as unknown as () => FloatNode
  )();

/** The scene has no fog. */
export const SCENE_FOG_NONE = 0;

/** The scene's fog is three's `Fog`. */
export const SCENE_FOG_RANGE = 1;

/** The scene's fog is three's `FogExp2`. */
export const SCENE_FOG_DENSITY = 2;

/**
 * A scene's fog as uniforms, so a volume can fog each of its samples at its
 * own depth rather than the whole of it at its hull's.
 */
export type SceneFogUniforms = {
  /** `SCENE_FOG_NONE`, `SCENE_FOG_RANGE` or `SCENE_FOG_DENSITY` */
  kind: UniformNode<"float", number>;

  /** In the working colour space, as three keeps it */
  color: UniformNode<"color", Color>;

  near: UniformNode<"float", number>;
  far: UniformNode<"float", number>;
  density: UniformNode<"float", number>;
};

/**
 * Make the uniforms a scene's fog is written into.
 * @returns Fresh uniforms, with no fog
 * @example
 * ```tsx
 * import { createSceneFog, writeSceneFog } from "@aeronautic/core";
 * import { Scene, Fog } from "three";
 *
 * const scene = new Scene();
 * const fog = createSceneFog();
 *
 * scene.fog = new Fog(0xaabbcc, 100, 20_000);
 * writeSceneFog(fog, scene);
 * ```
 */
export const createSceneFog = (): SceneFogUniforms => ({
  kind: uniform(SCENE_FOG_NONE) as UniformNode<"float", number>,
  color: uniform(new Color()) as unknown as UniformNode<"color", Color>,
  near: uniform(1) as UniformNode<"float", number>,
  far: uniform(1000) as UniformNode<"float", number>,
  density: uniform(0) as UniformNode<"float", number>,
});

/**
 * Write the fog an object is drawn in into the uniforms.
 *
 * Three's own fog nodes only fog a surface, at its own depth. A volume's light
 * comes from all along the ray, and is premultiplied, so it reads the same fog
 * from these and fogs it itself.
 * @param uniforms The uniforms
 * @param scene The scene it is drawn in, or anything with its `fog`
 * @example
 * ```tsx
 * import { createSceneFog, writeSceneFog } from "@aeronautic/core";
 * import { Scene, Fog } from "three";
 *
 * const scene = new Scene();
 * const fog = createSceneFog();
 *
 * scene.fog = new Fog(0xaabbcc, 100, 20_000);
 * writeSceneFog(fog, scene);
 * ```
 */
export const writeSceneFog = (
  uniforms: SceneFogUniforms,
  scene: Object3D | { fog?: Fog | FogExp2 | null } | null | undefined,
) => {
  const fog = (scene as { fog?: Fog | FogExp2 | null } | null | undefined)?.fog;

  if (!fog) {
    uniforms.kind.value = SCENE_FOG_NONE;

    return;
  }

  uniforms.color.value.copy(fog.color);

  if ((fog as FogExp2).isFogExp2) {
    uniforms.kind.value = SCENE_FOG_DENSITY;
    uniforms.density.value = (fog as FogExp2).density;
  } else {
    uniforms.kind.value = SCENE_FOG_RANGE;
    uniforms.near.value = (fog as Fog).near;
    uniforms.far.value = (fog as Fog).far;
  }
};

/**
 * How much of the light from a depth the fog replaces, 0 to 1, as three's
 * `rangeFogFactor` and `densityFogFactor` work it out for a surface there.
 * @param uniforms The fog
 * @param depth How far in front of the camera, in view space, positive
 * @returns The fog factor; zero with no fog
 * @example
 * ```tsx
 * import { createSceneFog, sceneFogFactor } from "@aeronautic/core";
 * import { MeshBasicNodeMaterial } from "three/webgpu";
 * import { float } from "three/tsl";
 *
 * const fog = createSceneFog();
 * const material = new MeshBasicNodeMaterial();
 *
 * material.opacityNode = sceneFogFactor(fog, float(500)).oneMinus();
 * ```
 */
export const sceneFogFactor = (
  uniforms: SceneFogUniforms,
  depth: FloatNode,
): FloatNode => {
  const kind = uniforms.kind as unknown as FloatNode;
  const density = uniforms.density as unknown as FloatNode;

  const range = smoothstep(
    uniforms.near as unknown as FloatNode,
    uniforms.far as unknown as FloatNode,
    depth,
  );

  const thick = float(1).sub(
    exp(density.mul(density).mul(depth).mul(depth).negate()),
  );

  return select(
    kind.lessThan(SCENE_FOG_RANGE - 0.5),
    float(0),
    select(kind.lessThan(SCENE_FOG_DENSITY - 0.5), range, thick),
  );
};

/**
 * `sceneFogFactor` on the CPU, for tests and for anything placed by hand.
 * @param fog The scene's fog, if any
 * @param depth How far in front of the camera, positive
 * @returns The fog factor
 * @example
 * ```tsx
 * import { fogFactor } from "@aeronautic/core";
 * import { Fog } from "three";
 *
 * fogFactor(new Fog(0xaabbcc, 100, 20_000), 5000);
 * ```
 */
export const fogFactor = (
  fog: Fog | FogExp2 | null | undefined,
  depth: number,
): number => {
  if (!fog) {
    return 0;
  }

  if ((fog as FogExp2).isFogExp2) {
    const density = (fog as FogExp2).density;

    return 1 - Math.exp(-density * density * depth * depth);
  }

  const { near, far } = fog as Fog;
  const share = Math.min(Math.max((depth - near) / (far - near), 0), 1);

  return share * share * (3 - 2 * share);
};
