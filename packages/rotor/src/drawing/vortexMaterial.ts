import {
  createPremultipliedMaterial,
  sceneViewZ,
  type FloatNode,
  type SceneBackdrop,
  type Vector2Node,
  type Vector3Node,
} from "@aeronautic/core";
import {
  Float32BufferAttribute,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Vector3,
} from "three";
import {
  attribute,
  cameraProjectionMatrix,
  cos,
  cross,
  Discard,
  exp,
  float,
  Fn,
  If,
  max,
  min,
  mix,
  modelViewMatrix,
  normalize,
  positionGeometry,
  screenUV,
  sin,
  smoothstep,
  uniform,
  varying,
  vec3,
  vec4,
} from "three/tsl";
import type { MeshBasicNodeMaterial, UniformNode } from "three/webgpu";
import { scatterLight, type LookUniforms } from "./lookUniforms";

// The tips' vortices: a ribbon a blade, laid along the helix by the GPU
// See docs/design/rotor.md

/** How far out a vortex's ribbon is drawn, in widths */
const VORTEX_SIGMAS = 3;

/** How far round each vortex is drawn, radians: three turns */
export const VORTEX_RADIANS = 6 * Math.PI;

const NOTHING = float(0) as unknown as FloatNode;

type FloatUniform = UniformNode<"float", number>;

/**
 * What the vortices' path is worked out from.
 * @internal
 */
export type VortexUniforms = {
  /** Where the first blade is, radians */
  azimuth: FloatUniform;

  blades: FloatUniform;

  /** 1 anticlockwise from above, -1 clockwise */
  turn: FloatUniform;

  radius: FloatUniform;

  /** How high over the hub the tips are, metres */
  tipHeight: FloatUniform;

  /** Landgrebe's three numbers, the sinking in metres a radian */
  contraction: FloatUniform;
  sinkBefore: FloatUniform;
  sinkAfter: FloatUniform;

  /** How far the air carries a vortex a radian, metres */
  drift: UniformNode<"vec3", Vector3>;

  /** The hub over the ground, metres */
  height: FloatUniform;

  /** Half a pixel's height, radians */
  pixel: FloatUniform;
};

/**
 * Make the vortices' uniforms.
 * @returns Fresh uniforms
 * @internal
 */
export const createVortexUniforms = (): VortexUniforms => {
  const number = (value: number) => uniform(value) as FloatUniform;

  return {
    azimuth: number(0),
    blades: number(4),
    turn: number(1),
    radius: number(1),
    tipHeight: number(0),
    contraction: number(0.3),
    sinkBefore: number(0),
    sinkAfter: number(0),
    drift: uniform(new Vector3()) as unknown as VortexUniforms["drift"],
    height: number(100),
    pixel: number(0),
  };
};

/**
 * A ribbon, drawn once a blade: each corner carries which side it is on and
 * how far along, and the cloud's extinction and width there.
 * @param segments How many along it
 * @param blades How many blades
 * @returns The geometry
 * @internal
 */
export const createVortexGeometry = (
  segments: number,
  blades: number,
): InstancedBufferGeometry => {
  const corners: number[] = [];
  const indices: number[] = [];

  for (let section = 0; section <= segments; section++) {
    // Closer together near the tip, where it curls in and clouds most
    const along = (section / segments) ** 1.5;

    corners.push(-1, along, 0, 1, along, 0);

    if (section === segments) break;

    const first = section * 2;

    indices.push(first, first + 1, first + 2, first + 1, first + 3, first + 2);
  }

  const geometry = new InstancedBufferGeometry();

  geometry.setAttribute("position", new Float32BufferAttribute(corners, 3));
  geometry.setAttribute(
    "vortexCloud",
    new Float32BufferAttribute(new Float32Array((segments + 1) * 4), 2),
  );
  geometry.setAttribute(
    "vortexBlade",
    new InstancedBufferAttribute(
      Float32Array.from({ length: blades }, (_unused, blade) => blade),
      1,
    ),
  );
  geometry.setIndex(indices);
  geometry.instanceCount = blades;

  return geometry;
};

/**
 * Where a vortex is, so far round behind the blade that left it.
 * @param uniforms The path's numbers
 * @param behind How far round, radians
 * @returns In the canonical frame: x aft, y up
 */
const pathAt = (uniforms: VortexUniforms, behind: FloatNode): Vector3Node => {
  const node = (name: keyof VortexUniforms) =>
    uniforms[name] as unknown as FloatNode;
  const spacing = float(2 * Math.PI).div(node("blades"));
  const blade = attribute("vortexBlade", "float") as unknown as FloatNode;
  const angle = node("azimuth").add(blade.mul(spacing)).sub(behind);
  const radius = node("radius").mul(
    mix(0.78, 1, exp(node("contraction").mul(behind).negate())),
  );
  const sunk = min(behind, spacing)
    .mul(node("sinkBefore"))
    .add(max(behind.sub(spacing), 0).mul(node("sinkAfter")));

  return vec3(
    cos(angle).mul(radius),
    node("tipHeight").sub(sunk),
    sin(angle).mul(radius).mul(node("turn")).negate(),
  ).add(
    (uniforms.drift as unknown as Vector3Node).mul(behind),
  ) as unknown as Vector3Node;
};

/**
 * What the vortices are drawn with.
 * @param uniforms Their path
 * @param look The light on them
 * @param backdrop The opaque scene, if drawn in a pass of its own
 * @returns The material
 * @internal
 */
export const createVortexMaterial = (
  uniforms: VortexUniforms,
  look: LookUniforms,
  backdrop?: SceneBackdrop,
): MeshBasicNodeMaterial => {
  const cloud = attribute("vortexCloud", "vec2") as unknown as Vector2Node;
  const behind = positionGeometry.y.mul(VORTEX_RADIANS);
  const path = pathAt(uniforms, behind);
  const toView = (point: Vector3Node) =>
    modelViewMatrix.mul(vec4(point, 1)).xyz as unknown as Vector3Node;
  const here = toView(path);
  const next = toView(pathAt(uniforms, behind.add(0.02)));
  const along = normalize(next.sub(here));
  const side = cross(normalize(here), along);

  // Seen end on, the ray runs along it: its slant, but not for ever
  const slant = max(side.length(), 0.15);

  // A pixel wide at least, its cloud spread over that
  const sigma = max(
    cloud.y,
    here.length().mul(uniforms.pixel as unknown as FloatNode),
  );
  const reach = sigma.mul(VORTEX_SIGMAS);
  const corner = here.add(normalize(side).mul(positionGeometry.x.mul(reach)));
  const height = uniforms.height as unknown as FloatNode;
  const radius = uniforms.radius as unknown as FloatNode;

  // It breaks up where it strikes the ground
  const isOver = smoothstep(0, radius.mul(0.3), height.add(path.y));
  const depth = varying(
    cloud.x.div(sigma.mul(Math.sqrt(2 * Math.PI)).mul(slant)).mul(isOver),
    "v_vortex_depth",
  ) as unknown as FloatNode;
  const across = varying(
    positionGeometry.x.mul(VORTEX_SIGMAS),
    "v_vortex_across",
  ) as unknown as FloatNode;
  const color = varying(
    scatterLight(look, here, NOTHING, NOTHING),
    "v_vortex_color",
  ) as unknown as Vector3Node;
  const viewZ = varying(corner.z, "v_vortex_z") as unknown as FloatNode;

  const material = createPremultipliedMaterial("RotorVortexMaterial");

  material.vertexNode = cameraProjectionMatrix.mul(vec4(corner, 1));
  material.colorNode = Fn(() => {
    const isHidden = viewZ.lessThan(
      sceneViewZ(backdrop?.depth.sample(screenUV)),
    );

    If(isHidden, () => {
      Discard();
    });

    const tau = depth.mul(exp(across.mul(across).mul(-0.5)));
    const stopped = float(1).sub(exp(tau.negate()));

    return vec4(color.mul(stopped), stopped);
  })();

  return material;
};
