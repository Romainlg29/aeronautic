import {
  sceneViewZ,
  valueNoise,
  type FloatNode,
  type SceneBackdrop,
  type Vector2Node,
  type Vector3Node,
  type Vector4Node,
} from "@aeronautic/core";
import {
  DoubleSide,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  DynamicDrawUsage,
  Float32BufferAttribute,
  Vector3,
} from "three";
import {
  attribute,
  cameraWorldMatrix,
  cameraProjectionMatrix,
  dot,
  exp,
  float,
  max,
  min,
  normalize,
  positionGeometry,
  screenUV,
  smoothstep,
  sqrt,
  uniform,
  varying,
  vec3,
  vec4,
} from "three/tsl";
import {
  CustomBlending,
  MeshBasicNodeMaterial,
  OneFactor,
  OneMinusSrcAlphaFactor,
} from "three/webgpu";

// The puffs, each a Gaussian blob met in closed form
// See docs/design/tires.md

/** How far out a puff's square is drawn, in σ: 1 % of it is left there */
const REACH_SIGMAS = 3;

/** How many tears there are to a σ */
const TEARS = 1.6;

/** Three numbers an instance, each of four floats. @internal */
export const PUFF_ATTRIBUTES = ["puffPlace", "puffSun", "puffSky"] as const;

/**
 * A square for each puff, written every frame: where it is in the camera's view
 * and its σ; the sunlight it scatters and its depth; the sky's and which it is.
 * @param puffs The most drawn
 * @returns The geometry
 * @internal
 */
export const createPuffGeometry = (puffs: number): InstancedBufferGeometry => {
  const geometry = new InstancedBufferGeometry();

  geometry.setAttribute(
    "position",
    new Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3),
  );
  geometry.setIndex([0, 1, 2, 0, 2, 3]);

  for (const name of PUFF_ATTRIBUTES) {
    const values = new InstancedBufferAttribute(new Float32Array(puffs * 4), 4);

    values.setUsage(DynamicDrawUsage);
    geometry.setAttribute(name, values);
  }

  // One of nothing, so the pipeline is built before the first touchdown
  geometry.instanceCount = 1;

  return geometry;
};

/**
 * The sun, as the material reads it: which way it is, in the camera's view.
 * @returns The uniform
 * @internal
 */
export const createSunUniform = () =>
  uniform(new Vector3(0, 1, 0)).setName("tires_sunView");

const readInstance = (name: (typeof PUFF_ATTRIBUTES)[number]) =>
  attribute(name, "vec4") as unknown as Vector4Node;

/** What the puffs scatter, over what they let through: premultiplied */
const createBlended = () => {
  const material = new MeshBasicNodeMaterial({
    transparent: true,
    depthTest: false,
    depthWrite: false,
    side: DoubleSide,
    fog: false,
  });

  material.blending = CustomBlending;
  material.blendSrc = OneFactor;
  material.blendDst = OneMinusSrcAlphaFactor;
  material.blendSrcAlpha = OneFactor;
  material.blendDstAlpha = OneMinusSrcAlphaFactor;

  return material;
};

/**
 * The material the puffs are drawn with.
 * @param sunView From `createSunUniform`
 * @param backdrop The opaque scene, when drawn in core's volume pass
 * @returns The material
 * @internal
 */
export const createPuffMaterial = (
  sunView: ReturnType<typeof createSunUniform>,
  backdrop?: SceneBackdrop,
): MeshBasicNodeMaterial => {
  const place = readInstance("puffPlace");
  const sigma = max(place.w, 1e-4);
  const corner = positionGeometry.xy as unknown as Vector2Node;

  // Wider seen off axis, where a sphere's picture is stretched
  const offAxis = min(place.xyz.length().div(max(place.z.negate(), 1e-3)), 2);
  const view = place.xyz.add(
    vec3(corner.mul(sigma).mul(REACH_SIGMAS).mul(offAxis), 0),
  );

  const viewAt = varying(view, "v_tires_view") as unknown as Vector3Node;
  const centre = varying(place.xyz, "v_tires_centre") as unknown as Vector3Node;
  const width = varying(sigma, "v_tires_sigma") as unknown as FloatNode;
  const sun = varying(
    readInstance("puffSun"),
    "v_tires_sun",
  ) as unknown as Vector4Node;
  const sky = varying(
    readInstance("puffSky"),
    "v_tires_sky",
  ) as unknown as Vector4Node;
  const seed = sky.w;

  const direction = normalize(viewAt);
  const closest = dot(direction, centre);
  const miss = direction.mul(closest).sub(centre).div(width);
  const miss2 = dot(miss, miss);

  // The share of the puff in front of the scene and of the camera: a smooth
  // step two σ either way is a Gaussian's sum to 2 %
  const wall = sceneViewZ(backdrop?.depth.sample(screenUV) as never)
    .negate()
    .div(max(direction.z.negate(), 1e-6));
  const before = (meters: FloatNode) =>
    smoothstep(width.mul(-2), width.mul(2), meters);
  const shown = max(
    before(wall.sub(closest) as unknown as FloatNode).sub(
      before(closest.negate() as unknown as FloatNode),
    ),
    0,
  );

  // Torn by eddies smaller than itself, which hold still as the camera turns
  const inWorld = cameraWorldMatrix.mul(vec4(miss, 0)).xyz;
  const torn = valueNoise(
    inWorld.mul(TEARS).add(seed.mul(7.3)) as unknown as Vector3Node,
  );
  const tau = sun.w.mul(exp(miss2.mul(-0.5))).mul(torn.mul(torn).mul(3));
  const alpha = float(1).sub(exp(tau.mul(shown).negate()));

  // Its near side is what is seen: how much of it the sunlight crossed to there
  const near = miss.sub(direction.mul(sqrt(max(float(2.25).sub(miss2), 0))));
  const crossed = smoothstep(
    -2,
    2,
    dot(near, sunView as unknown as Vector3Node).negate(),
  ).mul(sun.w);
  const light = sun.xyz.mul(exp(crossed.negate())).add(sky.xyz);

  const material = createBlended();

  material.name = "TirePuffMaterial";
  material.vertexNode = cameraProjectionMatrix.mul(vec4(view, 1));
  material.fragmentNode = vec4(light.mul(alpha), alpha);

  return material;
};
