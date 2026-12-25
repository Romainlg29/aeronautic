import {
  sceneDepth,
  sceneViewZ,
  type FloatNode,
  type SceneBackdrop,
  type Vector2Node,
  type Vector3Node,
  type Vector4Node,
} from "@aeronautic/core";
import {
  type BufferGeometry,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Matrix3,
  Vector2,
  Vector3,
  Vector4,
  Float32BufferAttribute,
} from "three";
import {
  CustomBlending,
  MeshBasicNodeMaterial,
  OneFactor,
  OneMinusSrcAlphaFactor,
  type UniformNode,
} from "three/webgpu";
import {
  Fn,
  attribute,
  cameraProjectionMatrix,
  dot,
  exp,
  float,
  length,
  max,
  mix,
  normalize,
  screenUV,
  select,
  smoothstep,
  tanh,
  uniform,
  varying,
  vec2,
  vec3,
  vec4,
} from "three/tsl";

// The strokes, collimated: drawn on the glass where the eye sees them through
// it at infinity
// See docs/design/hud.md

/** How far past a stroke its light is drawn, in standard deviations */
const REACH = 3.5;

/** erf(x) ≈ tanh(1.2 x), within 0.02, and odd as it is */
const ERF = 1.2028;

/** The glass's cut edge, metres */
const EDGE_METERS = 0.0008;

/** How far before the glass the scene may be and leave it seen: a frame, a pane */
const DEPTH_BIAS_METERS = 0.01;

/**
 * The strokes' uniforms.
 * @internal
 */
export type StrokeUniforms = {
  /** From the HUD's axes to the camera's */
  toView: UniformNode<"mat3", Matrix3>;

  /** The camera, in the HUD's axes, from the pilot's eye, metres */
  eye: UniformNode<"vec3", Vector3>;

  /** The glass: its middle, which way it faces, up along it, half its size */
  glass: UniformNode<"vec3", Vector3>;
  glassNormal: UniformNode<"vec3", Vector3>;
  glassUp: UniformNode<"vec3", Vector3>;
  glassHalf: UniformNode<"vec2", Vector2>;

  /** The field of view: left, bottom, right, top */
  field: UniformNode<"vec4", Vector4>;

  /** A stroke's standard deviation, radians */
  spread: UniformNode<"float", number>;

  /** Its light, in the scene's units */
  light: UniformNode<"vec3", Vector3>;
};

/** @internal */
export const createStrokeUniforms = (): StrokeUniforms => ({
  toView: uniform(new Matrix3()) as unknown as UniformNode<"mat3", Matrix3>,
  eye: uniform(new Vector3()) as unknown as UniformNode<"vec3", Vector3>,
  glass: uniform(new Vector3()) as unknown as UniformNode<"vec3", Vector3>,
  glassNormal: uniform(new Vector3()) as unknown as UniformNode<
    "vec3",
    Vector3
  >,
  glassUp: uniform(new Vector3()) as unknown as UniformNode<"vec3", Vector3>,
  glassHalf: uniform(new Vector2()) as unknown as UniformNode<"vec2", Vector2>,
  field: uniform(new Vector4()) as unknown as UniformNode<"vec4", Vector4>,
  spread: uniform(0.0004) as UniformNode<"float", number>,
  light: uniform(new Vector3()) as unknown as UniformNode<"vec3", Vector3>,
});

/**
 * A quad a stroke, the strokes themselves written each frame.
 * @param strokes x, y, x, y a stroke
 * @returns The geometry
 * @internal
 */
export const createStrokeGeometry = (strokes: Float32Array): BufferGeometry => {
  const geometry = new InstancedBufferGeometry();

  // x is along the stroke, 0 to 1, and y across it
  geometry.setAttribute(
    "position",
    new Float32BufferAttribute([0, -1, 0, 1, -1, 0, 1, 1, 0, 0, 1, 0], 3),
  );
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  geometry.setAttribute("stroke", new InstancedBufferAttribute(strokes, 4));
  geometry.instanceCount = 0;

  return geometry;
};

/** One inside a rectangle, none outside, over a soft edge. */
const inside = (point: Vector2Node, half: Vector2Node, edge: number) => {
  const past = point.abs().sub(half);

  return smoothstep(0, edge, max(past.x, past.y)).oneMinus();
};

/** Where a corner of a stroke's quad is on the glass, from the camera. */
const cornerNode = (uniforms: StrokeUniforms): Vector3Node =>
  Fn(() => {
    const corner = attribute("position", "vec3") as unknown as Vector3Node;
    const stroke = attribute("stroke", "vec4") as unknown as Vector4Node;
    const eye = uniforms.eye as unknown as Vector3Node;
    const glass = uniforms.glass as unknown as Vector3Node;
    const normal = uniforms.glassNormal as unknown as Vector3Node;
    const reach = (uniforms.spread as unknown as FloatNode).mul(REACH);

    // Nudged, so a stroke of no length still has a direction
    const along = normalize(stroke.zw.sub(stroke.xy).add(vec2(1e-9, 0)));
    const across = vec2(along.y.negate(), along.x);
    const point = mix(
      stroke.xy.sub(along.mul(reach)),
      stroke.zw.add(along.mul(reach)),
      corner.x,
    ).add(across.mul(reach).mul(corner.y));

    // Where the camera's ray that way meets the glass
    const ray = vec3(point, -1);

    return ray.mul(dot(glass.sub(eye), normal).div(dot(ray, normal)));
  })() as unknown as Vector3Node;

/**
 * How bright a stroke is at a point: as a round Gaussian spot leaves it, moved
 * along it at one speed, so two that meet end to end are as one.
 */
const writtenNode = (
  uniforms: StrokeUniforms,
  point: Vector2Node,
): FloatNode => {
  const stroke = attribute("stroke", "vec4") as unknown as Vector4Node;
  const spread = uniforms.spread as unknown as FloatNode;
  const whole = stroke.zw.sub(stroke.xy);
  const reach = max(length(whole), 1e-9);
  const along = whole.div(reach);
  const from = point.sub(stroke.xy);
  const scale = float(Math.SQRT1_2).div(spread);
  const at = dot(from, along);
  const off = from.x.mul(along.y).sub(from.y.mul(along.x)).mul(scale);
  const written = tanh(at.mul(scale).mul(ERF))
    .add(tanh(reach.sub(at).mul(scale).mul(ERF)))
    .mul(0.5);

  return exp(off.mul(off).negate()).mul(
    max(written, 0),
  ) as unknown as FloatNode;
};

/** Whether a point is seen through the glass, in the field its optics cover. */
const framedNode = (
  uniforms: StrokeUniforms,
  seen: Vector3Node,
  point: Vector2Node,
): FloatNode => {
  const field = uniforms.field as unknown as Vector4Node;
  const onGlass = (uniforms.eye as unknown as Vector3Node)
    .add(seen)
    .sub(uniforms.glass as unknown as Vector3Node);

  return inside(
    vec2(onGlass.x, dot(onGlass, uniforms.glassUp as unknown as Vector3Node)),
    uniforms.glassHalf as unknown as Vector2Node,
    EDGE_METERS,
  ).mul(
    inside(
      point.sub(field.xy.add(field.zw).mul(0.5)),
      field.zw.sub(field.xy).mul(0.5),
      0.001,
    ),
  );
};

/**
 * The strokes' material.
 * @param uniforms Its uniforms
 * @param backdrop The opaque scene, when it is drawn in a pass
 * @returns The material
 * @internal
 */
export const createStrokeMaterial = (
  uniforms: StrokeUniforms,
  backdrop?: SceneBackdrop,
): MeshBasicNodeMaterial => {
  const material = new MeshBasicNodeMaterial({
    transparent: true,
    depthTest: false,
    depthWrite: false,
    fog: false,
  });

  const seen = varying(cornerNode(uniforms)) as unknown as Vector3Node;
  const view = (uniforms.toView as unknown as Vector3Node).mul(
    seen,
  ) as unknown as Vector3Node;

  material.vertexNode = cameraProjectionMatrix.mul(
    vec4(view, 1),
  ) as unknown as Vector4Node;

  material.fragmentNode = Fn(() => {
    // Back to a direction: as it is seen, whichever part of the glass it is on
    const point = seen.xy.div(seen.z.negate()) as unknown as Vector2Node;

    // Hidden, if the scene is nearer than the glass
    const sceneZ = sceneViewZ(
      (backdrop?.depth ?? sceneDepth()).sample(screenUV) as never,
    );
    const clear = select(
      sceneZ.greaterThan(view.z.add(DEPTH_BIAS_METERS)),
      float(0),
      float(1),
    );

    return vec4(
      (uniforms.light as unknown as Vector3Node).mul(
        writtenNode(uniforms, point)
          .mul(framedNode(uniforms, seen, point))
          .mul(clear),
      ),
      0,
    );
  })() as unknown as Vector4Node;

  // Light added over what is behind
  material.blending = CustomBlending;
  material.blendSrc = OneFactor;
  material.blendDst = OneMinusSrcAlphaFactor;
  material.blendSrcAlpha = OneFactor;
  material.blendDstAlpha = OneMinusSrcAlphaFactor;

  return material;
};
