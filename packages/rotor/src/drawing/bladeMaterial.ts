import {
  PITCH_STATION,
  type FloatNode,
  type Vector2Node,
  type Vector3Node,
} from "@aeronautic/core";
import {
  BufferGeometry,
  Color,
  DoubleSide,
  Float32BufferAttribute,
} from "three";
import {
  atan,
  clamp,
  cos,
  dot,
  float,
  floor,
  fwidth,
  length,
  max,
  min,
  mix,
  modelViewMatrix,
  positionGeometry,
  positionView,
  select,
  sin,
  uniform,
  varying,
  vec3,
  vec4,
} from "three/tsl";
import { MeshStandardNodeMaterial, type UniformNode } from "three/webgpu";
import { STEEPEST_LOOK } from "../bladeBlur";

// The disc the blades sweep, each point as opaque as the share of the
// shutter a blade covered it. See docs/design/rotor.md

const AROUND = 96;
const OUTWARD = 4;

type FloatUniform = UniformNode<"float", number>;

/**
 * What the blades are drawn from.
 * @internal
 */
export type BladeUniforms = {
  /** Where the first blade is as the shutter closes, radians */
  azimuth: FloatUniform;

  /** How far they turn while it is open, radians */
  swept: FloatUniform;

  blades: FloatUniform;
  radius: FloatUniform;
  root: FloatUniform;
  chord: FloatUniform;

  /** At three quarters of the radius, and from the root to the tip */
  pitch: FloatUniform;
  twist: FloatUniform;

  /** The tangent of the coning angle */
  coning: FloatUniform;

  /** 1 anticlockwise from above, -1 clockwise */
  turn: FloatUniform;

  color: UniformNode<"color", Color>;
};

/**
 * Make the blades' uniforms.
 * @returns Fresh uniforms
 * @internal
 */
export const createBladeUniforms = (): BladeUniforms => {
  const named = (name: string, value: number) =>
    uniform(value).setName(`rotor_${name}`) as FloatUniform;

  return {
    azimuth: named("azimuth", 0),
    swept: named("swept", 0),
    blades: named("blades", 4),
    radius: named("radius", 1),
    root: named("root", 0),
    chord: named("chord", 0.1),
    pitch: named("pitch", 0),
    twist: named("twist", 0),
    coning: named("coning", 0),
    turn: named("turn", 1),
    color: uniform(new Color()) as unknown as BladeUniforms["color"],
  };
};

/**
 * The disc, a unit across: each corner carries its direction from the hub,
 * and in its height how far it is from the root to the tip.
 * @returns The geometry
 * @internal
 */
export const createDiscGeometry = (): BufferGeometry => {
  const corners: number[] = [];
  const normals: number[] = [];
  const indices: number[] = [];

  for (let ring = 0; ring <= OUTWARD; ring++) {
    for (let step = 0; step <= AROUND; step++) {
      const angle = (step / AROUND) * 2 * Math.PI;
      const first = ring * (AROUND + 1) + step;

      corners.push(Math.cos(angle), ring / OUTWARD, Math.sin(angle));
      normals.push(0, 1, 0);

      if (ring === OUTWARD || step === AROUND) continue;

      const above = first + AROUND + 1;

      indices.push(first, first + 1, above, above, first + 1, above + 1);
    }
  }

  const geometry = new BufferGeometry();

  geometry.setAttribute("position", new Float32BufferAttribute(corners, 3));
  geometry.setAttribute("normal", new Float32BufferAttribute(normals, 3));
  geometry.setIndex(indices);

  return geometry;
};

/** `summed` of bladeBlur.ts, on the GPU */
const summed = (blades: FloatNode, half: FloatNode): FloatNode => {
  const whole = floor(blades.add(0.5));

  return whole
    .mul(2)
    .mul(half)
    .add(clamp(blades.sub(whole), half.negate(), half));
};

/** A direction on the rotor, in the camera's axes */
const inView = (direction: Vector3Node): Vector3Node =>
  modelViewMatrix.mul(vec4(direction as never, 0))
    .xyz as unknown as Vector3Node;

/** `seenChord` of bladeBlur.ts, from this pixel's own line of sight */
const seenChord = (angle: FloatNode, pitch: FloatNode, turn: FloatNode) => {
  const onward = inView(
    vec3(sin(angle).negate(), 0, cos(angle).mul(turn).negate()) as never,
  );
  const down = dot(positionView, inView(vec3(0, 1, 0) as never)).negate();
  const least = float(1e-4);
  const away = select(
    down.lessThan(0),
    min(down, least.negate()),
    max(down, least),
  );
  const slope = clamp(
    dot(positionView, onward).div(away),
    -STEEPEST_LOOK,
    STEEPEST_LOOK,
  );

  return cos(pitch).add(sin(pitch).mul(slope)).abs();
};

/**
 * What the blades are drawn with: lit by the scene's own lights, and as
 * opaque as the shutter saw them.
 * @param uniforms What they are drawn from
 * @returns The material
 * @internal
 */
export const createBladeMaterial = (
  uniforms: BladeUniforms,
): MeshStandardNodeMaterial => {
  const node = (name: Exclude<keyof BladeUniforms, "color">) =>
    uniforms[name] as unknown as FloatNode;
  const outward = mix(node("root"), node("radius"), positionGeometry.y);
  const disc = positionGeometry.xz.mul(outward);
  const place = varying(disc, "v_rotor_disc") as unknown as Vector2Node;
  const distance = max(length(place), 1e-3);
  const angle = atan(place.y.mul(node("turn")).negate(), place.x);
  const perRadian = node("blades").div(2 * Math.PI);

  // A pixel sees a stretch of the disc: a sweep shorter than that is not seen
  const pixel = length(fwidth(place)).div(distance);
  const swept = max(node("swept"), pixel).mul(perRadian);
  const pitch = node("twist")
    .mul(node("radius").mul(PITCH_STATION).sub(distance))
    .div(max(node("radius").sub(node("root")), 1e-3))
    .add(node("pitch"));
  const width = node("chord").mul(seenChord(angle, pitch, node("turn")));
  const half = min(width.div(distance).mul(0.5).mul(perRadian), 0.5);

  // From where the shutter opened, the pixel's stretch centred on the point
  const opened = node("azimuth").add(max(pixel.sub(node("swept")), 0).mul(0.5));
  const from = angle.sub(opened).mul(perRadian).add(swept);
  const coverage = summed(from, half)
    .sub(summed(from.sub(swept), half))
    .div(swept);

  const material = new MeshStandardNodeMaterial({
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
    roughness: 0.6,
    metalness: 0,
  });

  material.name = "RotorBladeMaterial";
  material.positionNode = vec3(disc.x, outward.mul(node("coning")), disc.y);
  material.colorNode = vec3(uniforms.color as never);
  material.opacityNode = clamp(coverage, float(0), float(1));

  return material;
};
