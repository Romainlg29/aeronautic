import {
  sceneViewZ,
  valueNoise,
  type FloatNode,
  type SceneBackdrop,
  type Vector3Node,
  type Vector4Node,
} from "@aeronautic/core";
import {
  Float32BufferAttribute,
  DynamicDrawUsage,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
} from "three";
import {
  attribute,
  cameraProjectionMatrix,
  clamp,
  Discard,
  dot,
  exp,
  float,
  Fn,
  If,
  max,
  min,
  modelViewMatrix,
  normalize,
  positionGeometry,
  screenUV,
  tanh,
  varying,
  vec3,
  vec4,
} from "three/tsl";
import type { MeshBasicNodeMaterial } from "three/webgpu";
import {
  createScatteringMaterial,
  scatterLight,
  type LookUniforms,
} from "./lookUniforms";

/** How far out a puff's square is drawn, in widths */
const PUFF_SIGMAS = 2.6;

/** erf(x) is within 4 % of tanh(1.2 x) */
const ERROR_FUNCTION = 1.2;

/**
 * A square for each puff, facing the camera.
 * @param puffs The most there may be
 * @returns The geometry
 * @internal
 */
export const createDustGeometry = (puffs: number): InstancedBufferGeometry => {
  const geometry = new InstancedBufferGeometry();

  geometry.setAttribute(
    "position",
    new Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3),
  );
  geometry.setIndex([0, 1, 2, 0, 2, 3]);

  for (const name of ["puffPlace", "puffOptics"]) {
    const written = new InstancedBufferAttribute(
      new Float32Array(puffs * 4),
      4,
    );

    written.setUsage(DynamicDrawUsage);
    geometry.setAttribute(name, written);
  }

  geometry.instanceCount = 1;

  return geometry;
};

type PuffVaryings = {
  view: Vector3Node;
  centre: Vector3Node;
  color: Vector3Node;
  sigma: FloatNode;
  extinction: FloatNode;
  seed: FloatNode;
};

/**
 * How ragged a puff is where the ray crosses it: eddies half its size and a
 * quarter of it, which turn over with it.
 */
const raggedness = (at: Vector3Node, puff: PuffVaryings): FloatNode => {
  const point = at
    .sub(puff.centre)
    .div(puff.sigma)
    .add(vec3(puff.seed.mul(97), puff.seed.mul(61), puff.seed.mul(43)));

  // Turned from the noise's own axes, a lattice that would show, and each
  // octave from the other's
  const turned = vec3(
    dot(point, vec3(0.36, 0.48, -0.8)),
    dot(point, vec3(-0.8, 0.6, 0)),
    dot(point, vec3(0.48, 0.64, 0.6)),
  );
  const coarse = valueNoise(turned.mul(1.1) as unknown as Vector3Node);
  const fine = valueNoise(
    turned.zxy.mul(2.7).add(point.mul(0.6)) as unknown as Vector3Node,
  );

  return coarse.mul(0.65).add(fine.mul(0.35)).smoothstep(0.25, 0.8).mul(2);
};

/**
 * How much of a puff the ray meets before the scene stops it.
 * @param puff The puff
 * @param backdrop The opaque scene, if drawn in a pass of its own
 * @returns The optical depth
 */
const crossDust = (puff: PuffVaryings, backdrop?: SceneBackdrop) => {
  const direction = normalize(puff.view).toVar();
  const closest = dot(direction, puff.centre).toVar();
  const miss = max(
    dot(puff.centre, puff.centre).sub(closest.mul(closest)),
    0,
  ).toVar();
  const variance = puff.sigma.mul(puff.sigma).toVar();

  If(miss.greaterThan(variance.mul(PUFF_SIGMAS * PUFF_SIGMAS)), () => {
    Discard();
  });

  const end = sceneViewZ(backdrop?.depth.sample(screenUV))
    .negate()
    .div(max(direction.z.negate(), 1e-6));
  const scale = float(ERROR_FUNCTION).div(puff.sigma.mul(Math.SQRT2));

  // Held in reach: past 88 or so some GPUs' tanh is not a number
  const met = tanh(clamp(end.sub(closest).mul(scale), -5, 5))
    .add(tanh(clamp(closest.mul(scale), -5, 5)))
    .mul(0.5);

  // Down to nothing at the square's edge, where a Gaussian is not yet
  const edge = Math.exp((-PUFF_SIGMAS * PUFF_SIGMAS) / 2);
  const across = exp(miss.div(variance).mul(-0.5)).sub(edge);
  const point = direction.mul(closest) as unknown as Vector3Node;

  return puff.extinction
    .div(variance.mul(2 * Math.PI))
    .mul(across)
    .mul(max(met, 0))
    .mul(raggedness(point, puff));
};

/**
 * What the dust and the spray are drawn with.
 * @param uniforms The light on it
 * @param backdrop The opaque scene, if drawn in a pass of its own
 * @returns The material
 * @internal
 */
export const createDustMaterial = (
  uniforms: LookUniforms,
  backdrop?: SceneBackdrop,
): MeshBasicNodeMaterial => {
  const place = attribute("puffPlace", "vec4") as unknown as Vector4Node;
  const optics = attribute("puffOptics", "vec4") as unknown as Vector4Node;
  const centre = modelViewMatrix.mul(vec4(place.xyz, 1))
    .xyz as unknown as Vector3Node;
  const sigma = max(place.w, 1e-3) as unknown as FloatNode;

  // Wider off the picture's middle, where a ball is seen at a slant
  const slant = min(centre.length().div(max(centre.z.negate(), 1e-3)), 2);
  const view = centre.add(
    vec3(positionGeometry.xy.mul(sigma.mul(PUFF_SIGMAS).mul(slant)), 0),
  );
  const puff = {
    view: varying(view, "v_dust_view"),
    centre: varying(centre, "v_dust_centre"),
    color: varying(
      scatterLight(
        uniforms,
        centre,
        optics.y as unknown as FloatNode,
        optics.w as unknown as FloatNode,
      ),
      "v_dust_color",
    ),
    sigma: varying(sigma, "v_dust_sigma"),
    extinction: varying(optics.x, "v_dust_extinction"),
    seed: varying(optics.z, "v_dust_seed"),
  } as unknown as PuffVaryings;

  const material = createScatteringMaterial("RotorDustMaterial");

  material.vertexNode = cameraProjectionMatrix.mul(vec4(view, 1));
  material.colorNode = Fn(() => {
    If(puff.extinction.lessThanEqual(1e-9), () => {
      Discard();
    });

    const stopped = float(1)
      .sub(exp(crossDust(puff, backdrop).negate()))
      .toVar();

    If(stopped.lessThan(1e-3), () => {
      Discard();
    });

    return vec4(puff.color.mul(stopped), stopped);
  })();

  return material;
};
