import {
  sceneFogFactor,
  sceneViewZ,
  type FloatNode,
  type SceneBackdrop,
  type Vector2Node,
  type Vector3Node,
  type Vector4Node,
} from "@aeronautic/core";
import {
  CustomBlending,
  DoubleSide,
  OneFactor,
  OneMinusSrcAlphaFactor,
} from "three";
import {
  Discard,
  Fn,
  If,
  abs,
  attribute,
  cameraProjectionMatrix,
  cameraWorldMatrix,
  clamp,
  dot,
  float,
  length,
  max,
  mix,
  normalize,
  positionGeometry,
  pow,
  screenUV,
  select,
  sign,
  smoothstep,
  sqrt,
  texture3D,
  varying,
  vec2,
  vec3,
  vec4,
} from "three/tsl";
import { MeshBasicNodeMaterial } from "three/webgpu";
import { getPuffNoise } from "./puffNoise";
import type { PuffUniforms } from "./puffUniforms";

// Fire and smoke as soft balls broken up by a baked noise
// See docs/design/damage.md

/** Tiles of the noise in one radius of a puff, and in its finer detail. */
const NOISE_SCALE = 0.3;
const DETAIL_SCALE = 2.63;

/** How far towards the sun the second sample is, in tiles. */
const RELIEF_STEP = 0.07;

/** What each pixel of a puff is given. */
type PuffVaryings = {
  /** Where it is across the puff and along it, in radii */
  local: Vector2Node;

  /** Its view depth at the puff's middle plane */
  viewZ: FloatNode;

  /** Its radius, how long its straight part is each way in radii, its seed */
  shape: Vector3Node;

  /** Heat, opacity, erosion, and how far the smoke has faded */
  look: Vector4Node;

  /** Which way across, along and towards the eye are, in the world */
  across: Vector3Node;
  along: Vector3Node;
  toward: Vector3Node;
};

/** The vertex stage: a rectangle facing the eye, drawn out along its axis. */
const buildVertexStage = () => {
  const center = attribute("puffCenter", "vec4") as unknown as Vector4Node;
  const axis = attribute("puffAxis", "vec4") as unknown as Vector4Node;
  const radius = center.w;
  const corner = positionGeometry.xy;

  // Along the axis as it shows on the screen, or straight up without one
  const drawn = length(axis.xy);
  const along = select(
    drawn.greaterThan(1e-4),
    axis.xy.div(max(drawn, 1e-4)),
    vec2(0, 1),
  ).toVar();
  const across = vec2(along.y, along.x.negate());
  const view = center.xyz
    .add(axis.xyz.mul(sign(corner.y)))
    .add(vec3(across.mul(corner.x).add(along.mul(corner.y)).mul(radius), 0));
  const straight = drawn.div(max(radius, 1e-4));
  const toWorld = (direction: Vector3Node) =>
    cameraWorldMatrix.mul(vec4(direction, 0)).xyz;

  return {
    position: cameraProjectionMatrix.mul(vec4(view, 1)),
    varyings: {
      local: varying(
        vec2(corner.x, corner.y.mul(straight.add(1))),
        "v_puff_local",
      ),
      viewZ: varying(view.z, "v_puff_view_z"),
      shape: varying(vec3(radius, straight, axis.w), "v_puff_shape"),
      look: varying(attribute("puffLook", "vec4"), "v_puff_look"),
      across: varying(
        toWorld(vec3(across, 0) as unknown as Vector3Node),
        "v_puff_across",
      ),
      along: varying(
        toWorld(vec3(along, 0) as unknown as Vector3Node),
        "v_puff_along",
      ),
      toward: varying(
        toWorld(vec3(0, 0, 1) as unknown as Vector3Node),
        "v_puff_toward",
      ),
    } as unknown as PuffVaryings,
  };
};

/** The billows at a place, 0 in a crease to 1. */
const sampleBillows = (at: Vector3Node): FloatNode => {
  const noise = texture3D(getPuffNoise());

  return noise
    .sample(at)
    .r.mul(0.68)
    .add(noise.sample(at.mul(DETAIL_SCALE)).r.mul(0.32)) as FloatNode;
};

/** The fire's light at a temperature: red, then its colour, then pale. */
const glowAt = (temperature: FloatNode, fire: Vector3Node): Vector3Node => {
  const red = fire.mul(vec3(0.55, 0.16, 0.06));
  const pale = mix(fire, vec3(max(fire.x, max(fire.y, fire.z))), 0.42);
  const color = mix(
    mix(red, fire, smoothstep(0.1, 0.5, temperature)),
    pale,
    smoothstep(0.55, 1, temperature),
  );

  return color.mul(pow(temperature, 2.4)) as unknown as Vector3Node;
};

/** The sun's and the sky's light on the smoke. */
const lightSmoke = (
  normal: Vector3Node,
  billows: FloatNode,
  relief: FloatNode,
  { sun, sky, sunDirection }: PuffUniforms,
): Vector3Node => {
  const facing = dot(normal, vec3(sunDirection as unknown as Vector3Node));
  const lit = clamp(facing.mul(0.5).add(0.42).add(relief), 0, 1);
  const open = mix(float(0.4), float(1), billows);
  const above = normal.y.mul(0.3).add(0.5);

  return vec3(sun as unknown as Vector3Node)
    .mul(lit.mul(lit).mul(1.15))
    .add(vec3(sky as unknown as Vector3Node).mul(above))
    .mul(open) as unknown as Vector3Node;
};

/** Where a pixel meets a puff's front. */
type PuffHit = {
  /** How far off the straight part it is along it, in radii */
  past: FloatNode;

  /** How far the front bulges there, and how far inside it is, in radii */
  bulge: FloatNode;
  inside: FloatNode;

  /** How much of it is in front of the scene, and is not lost in the fog */
  clear: FloatNode;
  kept: FloatNode;
};

/** Where the pixel is on the puff, thrown away if it is off it. */
const hitPuff = (
  puff: PuffVaryings,
  uniforms: PuffUniforms,
  backdrop?: SceneBackdrop,
): PuffHit => {
  const { x: radius, y: straight } = puff.shape;

  // Off the middle of the straight part, or of the round end past it
  const past = max(abs(puff.local.y).sub(straight), 0).mul(sign(puff.local.y));
  const miss2 = puff.local.x.mul(puff.local.x).add(past.mul(past)).toVar();

  If(miss2.greaterThanEqual(1), () => {
    Discard();
  });

  const bulge = sqrt(max(float(1).sub(miss2), 0)).toVar();

  // Soft where it meets the scene: its front is `bulge` nearer than it is
  const sceneZ = sceneViewZ(backdrop?.depth.sample(screenUV) as never);
  const front = puff.viewZ.add(bulge.mul(radius));

  return {
    past,
    bulge,
    inside: float(1).sub(sqrt(miss2)).toVar(),
    clear: clamp(front.sub(sceneZ).div(radius.mul(0.6)), 0, 1).toVar(),
    kept: sceneFogFactor(uniforms.fog, max(puff.viewZ.negate(), 0))
      .oneMinus()
      .toVar(),
  };
};

/** A glow, the flash's or a spark's: light, and nothing hidden. */
const shadeGlow = (
  heat: FloatNode,
  { inside, clear, kept }: PuffHit,
  fire: Vector3Node,
) => {
  const white = vec3(max(fire.x, max(fire.y, fire.z)));
  const falloff = inside.mul(inside).mul(inside).mul(inside);

  return mix(fire, white, 0.22).mul(falloff.mul(heat).mul(clear).mul(kept));
};

/**
 * How much of a long puff there is towards its ends, so the next one along,
 * which overlaps it there, does not show twice as thick. A ball has none.
 */
const fadeEnds = ({ local, shape }: PuffVaryings) =>
  clamp(
    shape.y
      .add(1)
      .sub(abs(local.y))
      .div(clamp(shape.y, 0.01, 1).mul(1.5)),
    0,
    1,
  );

/** The smoke's light and the fire's, and how much is hidden behind them. */
const shadeSmoke = (
  puff: PuffVaryings,
  hit: PuffHit,
  uniforms: PuffUniforms,
) => {
  const { past, bulge, inside, clear, kept } = hit;
  const { x: heat, y: opacity, z: erosion, w: faded } = puff.look;
  const seed = puff.shape.z;
  const toward = puff.toward.mul(bulge);
  const sideways = puff.across.mul(puff.local.x);

  const at = sideways
    .add(puff.along.mul(puff.local.y))
    .add(toward)
    .mul(NOISE_SCALE)
    .add(vec3(seed, seed.mul(1.7), seed.mul(2.3)))
    .toVar() as unknown as Vector3Node;
  const toSun = vec3(uniforms.sunDirection as unknown as Vector3Node);
  const billows = sampleBillows(at).toVar();
  const relief = billows
    .sub(sampleBillows(at.add(toSun.mul(RELIEF_STEP)) as Vector3Node))
    .mul(1.6) as unknown as FloatNode;

  const shape = inside
    .mul(2.2)
    .add(billows.sub(0.5).mul(1.7))
    .sub(0.45)
    .sub(erosion.mul(1.4));
  const alpha = smoothstep(0, 0.6, shape)
    .mul(opacity)
    .mul(clear)
    .mul(fadeEnds(puff))
    .toVar();
  const normal = normalize(
    sideways.add(puff.along.mul(past)).add(toward),
  ) as unknown as Vector3Node;
  const smoke = mix(
    vec3(uniforms.fresh as unknown as Vector3Node),
    vec3(uniforms.faded as unknown as Vector3Node),
    faded,
  ).mul(lightSmoke(normal, billows, relief, uniforms));

  // The creases stay hot as the billows' tops cool to soot
  const temperature = clamp(
    heat.mul(1.45).sub(billows.mul(float(1.15).sub(heat.mul(0.35)))),
    0,
    1,
  ) as unknown as FloatNode;
  const fire = glowAt(
    temperature,
    vec3(uniforms.fire as unknown as Vector3Node),
  );
  const haze = vec3(uniforms.fog.color as never).mul(kept.oneMinus());

  return vec4(smoke.add(fire).mul(kept).add(haze).mul(alpha), alpha);
};

/** What one pixel of a puff adds, and what it hides. */
const buildFragment = (
  puff: PuffVaryings,
  uniforms: PuffUniforms,
  backdrop?: SceneBackdrop,
) =>
  Fn(() => {
    const hit = hitPuff(puff, uniforms, backdrop);
    const glow = shadeGlow(
      puff.look.x,
      hit,
      vec3(uniforms.fire as unknown as Vector3Node),
    );

    return select(
      puff.look.z.lessThan(0),
      vec4(glow, 0),
      shadeSmoke(puff, hit, uniforms),
    );
  })();

/**
 * The material every puff of an effect is drawn with.
 * @param uniforms What they share
 * @param backdrop The opaque scene, when drawn in a pass of their own
 * @returns The material
 * @internal
 */
export const createPuffMaterial = (
  uniforms: PuffUniforms,
  backdrop?: SceneBackdrop,
): MeshBasicNodeMaterial => {
  const { position, varyings } = buildVertexStage();
  const material = new MeshBasicNodeMaterial();

  material.name = "PuffMaterial";
  material.transparent = true;
  material.fog = false;
  material.side = DoubleSide;
  material.depthTest = false;
  material.depthWrite = false;
  material.blending = CustomBlending;
  material.blendSrc = OneFactor;
  material.blendDst = OneMinusSrcAlphaFactor;
  material.blendSrcAlpha = OneFactor;
  material.blendDstAlpha = OneMinusSrcAlphaFactor;
  material.vertexNode = position as unknown as Vector4Node;
  material.fragmentNode = buildFragment(
    varyings,
    uniforms,
    backdrop,
  ) as unknown as Vector4Node;

  return material;
};
