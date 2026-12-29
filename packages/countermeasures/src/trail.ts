import {
  createPremultipliedMaterial,
  createQuadGeometry,
  erf,
  type FloatNode,
  type SceneBackdrop,
  type Vector3Node,
  type Vector4Node,
} from "@aeronautic/core";
import type { InstancedBufferGeometry } from "three";
import {
  attribute,
  cameraProjectionMatrix,
  cross,
  dot,
  exp,
  float,
  highpModelViewMatrix,
  max,
  mix,
  normalize,
  positionGeometry,
  select,
  uniform,
  varying,
  vec2,
  vec3,
  vec4,
} from "three/tsl";
import { Vector3, type MeshBasicNodeMaterial } from "three/webgpu";
import { unlessHidden } from "./hidden";

// The flame the airstream draws off the grain
// See docs/design/countermeasures.md, "The flame's trail"

/**
 * How many e-folds of the light it is drawn over: it falls as (1 - x/L)²,
 * which starts as e^-2x/L does, and ends at nothing
 * @internal
 */
export const TRAIL_E_FOLDS = 2;

/**
 * How dim its end is taken to be, for its colour, in e-folds
 * @internal
 */
export const TRAIL_COLOR_E_FOLDS = 3;

/** How far past its ends and sides it is drawn, in its own σ */
const REACH = 3.5;

/** The shortest it is taken to be, in σ: a ball, to the eye */
const SHORTEST = 0.5;

/**
 * What is written of each: where its head is and its σ; its end from there and
 * how wide its light would be as bright as a flame, m²; and that brightness.
 * @internal
 */
export const TRAIL_ATTRIBUTES = [
  "flameHead",
  "flameTail",
  "flameLight",
] as const;

/**
 * Its colours, at the grain and as it goes out
 * @internal
 */
export type TrailUniforms = {
  hot: { value: Vector3 };
  cool: { value: Vector3 };
};

/** @internal */
export const createTrailUniforms = (): TrailUniforms => ({
  hot: uniform(new Vector3(1, 1, 1)).setName("flares_hot"),
  cool: uniform(new Vector3(1, 1, 1)).setName("flares_cool"),
});

/**
 * A quad a flare, rewritten each frame.
 * @param count How many flares
 * @returns The geometry
 * @internal
 */
export const createTrailGeometry = (count: number): InstancedBufferGeometry =>
  createQuadGeometry("puff", count, TRAIL_ATTRIBUTES);

const read = (name: (typeof TRAIL_ATTRIBUTES)[number]) =>
  attribute(name, "vec4") as unknown as Vector4Node;

/**
 * Where a corner is in the eye's view, and where that is in the flame: along it
 * from its head and across it, in its σ. Each eye of a headset has its own.
 */
const placeCorner = () => {
  const head = read("flameHead");
  const sigma = max(head.w, 1e-4);
  const from = highpModelViewMatrix.mul(vec4(head.xyz, 1))
    .xyz as unknown as Vector3Node;
  const back = highpModelViewMatrix.mul(vec4(read("flameTail").xyz, 0))
    .xyz as unknown as Vector3Node;

  // As long as it looks from here: a ball from right behind it
  const toEye = normalize(from.negate());
  const seen = back.sub(toEye.mul(dot(back, toEye)));
  const length = seen.length();
  const along = select(
    length.greaterThan(1e-3),
    seen.div(max(length, 1e-3)),
    normalize(cross(toEye, vec3(0.01, 1, 0.02))),
  ) as unknown as Vector3Node;
  const long = max(length.div(sigma), SHORTEST);
  const share = positionGeometry.x.mul(0.5).add(0.5);
  const spot = vec2(
    share.mul(long).add(positionGeometry.x.mul(REACH)),
    positionGeometry.y.mul(REACH),
  );
  const view = from
    .add(back.mul(share))
    .add(along.mul(positionGeometry.x.mul(REACH).mul(sigma)))
    .add(cross(toEye, along).mul(spot.y).mul(sigma));

  return { view, spot, long };
};

/**
 * How bright the flame looks at a place, against all its light in one ball: a
 * line of balls of hot products, each dimmer than the last, summed in closed
 * form. It holds the same light from every side.
 * @param along From its head, in its σ
 * @param long How long it looks, in its σ
 * @returns ∫ 3 t² exp(-(along - long (1 - t))² / 2) dt, t from 0 to 1
 */
const sumAlong = (along: FloatNode, long: FloatNode): FloatNode => {
  const end = along.sub(long);
  const bell = (at: FloatNode) => exp(at.mul(at).mul(-0.5));
  const area = erf(along.mul(Math.SQRT1_2))
    .sub(erf(end.mul(Math.SQRT1_2)))
    .mul(Math.sqrt(Math.PI / 2));
  const total = end
    .mul(end)
    .add(1)
    .mul(area)
    .sub(along.mul(bell(along)).sub(end.mul(bell(end))))
    .add(end.mul(2).mul(bell(along).sub(bell(end))));

  return max(total, 0)
    .mul(3)
    .div(long.mul(long).mul(long)) as unknown as FloatNode;
};

/**
 * The flames' material: their light added over what is behind, no brighter
 * than a flame is, hidden by what is in front.
 * @param uniforms Their colours
 * @param backdrop The opaque scene, when drawn in core's volume pass
 * @returns The material
 * @internal
 */
export const createTrailMaterial = (
  uniforms: TrailUniforms,
  backdrop?: SceneBackdrop,
): MeshBasicNodeMaterial => {
  const material = createPremultipliedMaterial("CountermeasuresTrailMaterial");
  const placed = placeCorner();
  const view = varying(placed.view, "v_flame_view");
  const spot = varying(placed.spot, "v_flame_spot");
  const long = varying(placed.long, "v_flame_long") as unknown as FloatNode;
  const sigma = read("flameHead").w;

  // All its light in one ball, against as bright as a flame gets
  const ball = varying(
    read("flameTail").w.div(max(sigma.mul(sigma), 1e-8).mul(2 * Math.PI)),
    "v_flame_ball",
  );
  const along = spot.x as unknown as FloatNode;
  const depth = ball
    .mul(sumAlong(along, long))
    .mul(exp(spot.y.mul(spot.y).mul(-0.5)));
  const left = along.div(long).oneMinus().clamp(0, 1);
  const color = mix(
    uniforms.cool as unknown as Vector3Node,
    uniforms.hot as unknown as Vector3Node,
    left.mul(left),
  );

  material.vertexNode = cameraProjectionMatrix.mul(vec4(placed.view, 1));
  material.fragmentNode = unlessHidden(
    vec4(
      color
        .mul(varying(read("flameLight").xyz, "v_flame_light"))
        .mul(float(1).sub(exp(depth.negate()))),
      0,
    ) as unknown as Vector4Node,
    backdrop,
    view.z as unknown as FloatNode,
  );

  // With no pass of its own the depth test hides it, in a headset too
  material.depthTest = !backdrop;

  return material;
};
