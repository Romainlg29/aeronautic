import {
  sceneViewZ,
  type FloatNode,
  type SceneBackdrop,
  type Vector3Node,
  type Vector4Node,
} from "@aeronautic/core";
import { DoubleSide } from "three";
import {
  Fn,
  attribute,
  cross,
  dot,
  exp,
  float,
  max,
  mix,
  normalize,
  positionGeometry,
  positionView,
  screenUV,
  select,
  sign,
  smoothstep,
  sqrt,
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

/** How far out a line is drawn, in σ: a 3000th of a light's peak is left */
const REACH_SIGMAS = 4;

const vector = (name: string) =>
  attribute(name, "vec4") as unknown as Vector4Node;

/** The error function, to 1.3e-4 (Winitzki, 2008) */
const errorFunction = (x: FloatNode): FloatNode => {
  const square = x.mul(x);
  const bend = square.mul(0.147);
  const fall = square.mul(bend.add(4 / Math.PI)).div(bend.add(1));

  return sign(x).mul(sqrt(float(1).sub(exp(fall.negate())))) as FloatNode;
};

/**
 * The corner of a line's quad, and where it is along and across the line as
 * the eye sees it.
 */
const lineCorner = () => {
  const start = vector("lineStart");
  const end = vector("lineEnd");
  const from = start.xyz as unknown as Vector3Node;
  const to = end.xyz as unknown as Vector3Node;
  const run = to.sub(from);
  const middle = normalize(from.add(to));

  // Square to the line and to the view. Seen end on, any way will do
  const square = cross(from, to);
  const isEndOn = dot(square, square).lessThan(
    dot(from, from)
      .mul(max(dot(run, run), 1e-6))
      .mul(1e-8),
  );
  const side = normalize(
    select(isEndOn, cross(middle, vec3(0.6, 0.8, 0)), square),
  );
  const upward = cross(side, middle);
  const along = upward.mul(select(dot(upward, run).lessThan(0), -1, 1));

  const isEnd = positionGeometry.x.greaterThan(0.5);
  const sigma = select(isEnd, end.w, start.w);
  const reach = sigma.mul(REACH_SIGMAS);
  const across = reach.mul(positionGeometry.y);
  const length = max(dot(along, run), start.w.mul(0.1));

  return {
    position: select(isEnd, to, from)
      .add(along.mul(select(isEnd, reach, reach.negate())))
      .add(side.mul(across)) as unknown as Vector3Node,
    across: varying(across) as unknown as FloatNode,
    along: varying(
      select(isEnd, length.add(reach), reach.negate()),
    ) as unknown as FloatNode,
    length: varying(length) as unknown as FloatNode,
    startSigma: varying(start.w) as unknown as FloatNode,
    endSigma: varying(end.w) as unknown as FloatNode,
    light: varying(vector("lineLight")) as unknown as Vector4Node,
  };
};

/**
 * The material of lines of light, or of smoke.
 * @param kind Light is added over what is behind; smoke hides it too
 * @param backdrop The opaque scene, when drawn in core's volume pass
 * @returns The material
 * @internal
 */
export const createLineMaterial = (
  kind: "light" | "smoke",
  backdrop?: SceneBackdrop,
): MeshBasicNodeMaterial => {
  const material = new MeshBasicNodeMaterial({
    transparent: true,
    depthWrite: false,
    fog: false,
    side: DoubleSide,
    blending: CustomBlending,
    blendSrc: OneFactor,
    blendDst: OneMinusSrcAlphaFactor,
    blendSrcAlpha: OneFactor,
    blendDstAlpha: OneMinusSrcAlphaFactor,
  });
  const line = lineCorner();

  // Laid in view space: the mesh is given the camera's own transform
  material.positionNode = line.position;

  material.fragmentNode = Fn(() => {
    const share = line.along.div(line.length).clamp(0, 1);
    const sigma = mix(line.startSigma, line.endSigma, share) as FloatNode;
    const width = line.across.div(sigma);
    const scale = sigma.mul(Math.SQRT2);

    // Its share of the line at this point of the picture, a square metre. Two
    // lines end to end add up to one: each one's end is the other's start
    const swept = errorFunction(line.along.div(scale) as FloatNode)
      .sub(errorFunction(line.along.sub(line.length).div(scale) as FloatNode))
      .mul(0.5)
      .div(line.length);
    const density = exp(width.mul(width).mul(-0.5))
      .div(sigma.mul(Math.sqrt(2 * Math.PI)))
      .mul(swept)
      .mul(line.light.w);

    // Gone as the camera flies through it, not cut by the near plane
    const near = smoothstep(0, sigma.mul(2), positionView.z.negate());
    const hidden = backdrop
      ? select(
          positionView.z.lessThan(
            sceneViewZ(backdrop.depth.sample(screenUV) as never),
          ),
          0,
          1,
        )
      : float(1);
    const seen = density.mul(near).mul(hidden);

    if (kind === "light") return vec4(line.light.rgb.mul(seen), 0);

    const alpha = float(1).sub(exp(seen.negate()));

    return vec4(line.light.rgb.mul(alpha), alpha);
  })() as unknown as Vector4Node;

  return material;
};
