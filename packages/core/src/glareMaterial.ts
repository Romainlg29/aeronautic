import type { Vector4Node, Vector3Node, FloatNode } from "./nodeTypes";
import {
  BufferGeometry,
  Float32BufferAttribute,
  Matrix4,
  type Camera,
} from "three";
import {
  CustomBlending,
  MeshBasicNodeMaterial,
  OneFactor,
  OneMinusSrcAlphaFactor,
  type Node,
  type UniformNode,
} from "three/webgpu";
import { isHeadset } from "./headset";
import { sceneDepth, sceneViewZ } from "./scene";
import type { SceneBackdrop } from "./volumePass";
import {
  Fn,
  asin,
  attribute,
  cameraProjectionMatrix,
  cameraViewMatrix,
  clamp,
  float,
  length,
  max,
  min,
  normalize,
  pow,
  select,
  uniform,
  vec4,
} from "three/tsl";

// The lights as the eye sees them
// See docs/design/core.md

/** Floats per vertex of each of the glare quads' attributes */
export const GLARE_ATTRIBUTES = {
  /** Where the corner is on the screen, NDC */
  position: 3,

  /** The view ray through it, in view space */
  ray: 3,

  /** The light's direction in view space, and its view z */
  light: 4,

  /**
   * Its illuminance at the eye in the scene's units, red, green and blue,
   * and the angular radius of its own disc, radians
   */
  glow: 4,

  /**
   * Where it is on the screen, uv, or below zero if off it; its disc's
   * luminance per lux; and how far in front of it the scene may be and
   * leave it seen, metres
   */
  centre: 4,
} as const;

/**
 * The glare's quads, two triangles a light, their corners rewritten each
 * frame.
 * @param count How many lights
 * @returns The geometry
 * @example
 * ```tsx
 * import { createGlareGeometry, glareLaid } from "@aeronautic/core";
 *
 * const geometry = createGlareGeometry(8);
 *
 * glareLaid(geometry, 0);
 * ```
 */
export const createGlareGeometry = (count: number): BufferGeometry => {
  const geometry = new BufferGeometry();
  const vertices = Math.max(count, 1) * 6;

  for (const [name, size] of Object.entries(GLARE_ATTRIBUTES)) {
    // Not marked dynamic: three sends a dynamic attribute whole at every
    // draw, whether it changed or not. `glareLaid` sends what was laid
    geometry.setAttribute(
      name,
      new Float32BufferAttribute(new Float32Array(vertices * size), size),
    );
  }

  geometry.setDrawRange(0, count * 6);

  return geometry;
};

/**
 * The glare's uniforms.
 */
export type GlareUniforms = {
  /** The CIE equation's age factor, 1 + (A/62.5)⁴ */
  age: UniformNode<"float", number>;

  /** The eyes' pigmentation */
  pigmentation: UniformNode<"float", number>;
};

/**
 * Make the glare's uniforms.
 * @returns Fresh uniforms
 * @example
 * ```tsx
 * import { createGlareUniforms, createGlareMaterial } from "@aeronautic/core";
 *
 * const uniforms = createGlareUniforms();
 * const material = createGlareMaterial(uniforms);
 *
 * console.log(material.name);
 * ```
 */
export const createGlareUniforms = (): GlareUniforms => ({
  age: uniform(1) as UniformNode<"float", number>,
  pigmentation: uniform(0.5) as UniformNode<"float", number>,
});

/** No nearer than this is glare drawn in a headset, metres */
const NEAREST_METERS = 1;

/**
 * A glare quad's corner as each eye of a headset sees it. It was laid for the
 * first: at the light's own depth it is where the light is for both, and the
 * depth test hides it.
 * @returns The corner
 */
const cornerForEachEye = (): Vector4Node => {
  const ray = attribute("ray", "vec3") as unknown as Vector3Node;
  const depth = max(
    (attribute("light", "vec4") as unknown as Vector4Node).w
      .add((attribute("centre", "vec4") as unknown as Vector4Node).w)
      .negate(),
    NEAREST_METERS,
  );
  const laidFrom = uniform(new Matrix4()).onRenderUpdate(
    ({ camera }: { camera: Camera | null }, self) => {
      if (camera) self.value.copy(camera.matrixWorld);
    },
  ) as unknown as Node<"mat4">;
  const world = laidFrom.mul(vec4(ray.mul(depth.div(ray.z.negate())), 1));

  return cameraProjectionMatrix.mul(
    cameraViewMatrix.mul(world),
  ) as unknown as Vector4Node;
};

/**
 * The glare's material.
 * @param uniforms Its uniforms
 * @param backdrop The opaque scene, when the glare is drawn in a volume
 *   pass: its depth hides the lights. Left out, the frame's own
 * @returns The material
 * @example
 * ```tsx
 * import { createGlareGeometry, createGlareMaterial, createGlareUniforms } from "@aeronautic/core";
 * import { Mesh } from "three";
 *
 * const mesh = new Mesh(
 *   createGlareGeometry(8),
 *   createGlareMaterial(createGlareUniforms()),
 * );
 *
 * mesh.frustumCulled = false;
 * ```
 */
export const createGlareMaterial = (
  uniforms: GlareUniforms,
  backdrop?: SceneBackdrop,
): MeshBasicNodeMaterial => {
  const age = uniforms.age as unknown as FloatNode;
  const pigmentation = uniforms.pigmentation as unknown as FloatNode;

  const material = new MeshBasicNodeMaterial({
    transparent: true,
    depthTest: false,
    depthWrite: false,
    fog: false,
  });

  // Laid on the screen as they are: the CPU worked out where
  const corner = attribute("position", "vec3") as unknown as Vector3Node;

  const place = Fn(({ camera }: { camera: Camera }) =>
    isHeadset(camera) && !backdrop
      ? cornerForEachEye()
      : vec4(corner.xy, 0.5, 1),
  ) as unknown as () => Vector4Node;

  const shade = Fn(({ camera }: { camera: Camera }) => {
    const ray = normalize(attribute("ray", "vec3") as unknown as Vector3Node);
    const light = attribute("light", "vec4") as unknown as Vector4Node;
    const glow = attribute("glow", "vec4") as unknown as Vector4Node;
    const centre = attribute("centre", "vec4") as unknown as Vector4Node;

    // The angle off the light, from the chord between the two directions,
    // which keeps its precision near the light where an arccosine does not
    const chord = length(ray.sub(light.xyz));
    const theta = asin(min(chord.mul(0.5), 1)).mul(2) as unknown as FloatNode;
    const degrees = clamp(theta.mul(180 / Math.PI), 0.1, 100);

    // CIE 146:2002, per lux at the eye, and the light's own disc inside it
    const veil = float(10)
      .div(pow(degrees, 3))
      .add(
        float(5)
          .div(degrees.mul(degrees))
          .add(pigmentation.mul(0.1).div(degrees))
          .mul(age),
      )
      .add(pigmentation.mul(0.0025));
    const spread = select(theta.lessThan(glow.w), centre.z, veil);

    // In a headset the depth test hides it
    if (isHeadset(camera) && !backdrop) return vec4(glow.rgb.mul(spread), 0);

    // Hidden, if the scene at the light is nearer than it
    const onScreen = centre.x.greaterThanEqual(0);
    const sceneZ = sceneViewZ(
      (backdrop?.depth ?? sceneDepth()).sample(centre.xy) as never,
    );
    const seen = select(
      onScreen.and(sceneZ.greaterThan(light.w.add(centre.w))),
      float(0),
      float(1),
    );

    return vec4(glow.rgb.mul(spread).mul(seen), 0);
  }) as unknown as () => Vector4Node;

  material.vertexNode = place();
  material.fragmentNode = shade();

  // Light added over what is behind
  material.blending = CustomBlending;
  material.blendSrc = OneFactor;
  material.blendDst = OneMinusSrcAlphaFactor;
  material.blendSrcAlpha = OneFactor;
  material.blendDstAlpha = OneMinusSrcAlphaFactor;

  return material;
};
