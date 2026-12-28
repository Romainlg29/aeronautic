import { wallViewZ } from "../headset";
import type { FloatNode, Vector3Node } from "../nodeTypes";
import { sceneFogFactor } from "../scene";
import type { SceneBackdrop } from "../volumePass";
import {
  CustomBlending,
  DoubleSide,
  OneFactor,
  OneMinusSrcAlphaFactor,
  type DataArrayTexture,
} from "three";
import {
  Discard,
  Fn,
  If,
  cameraProjectionMatrix,
  dot,
  exp,
  float,
  highpModelViewMatrix,
  max,
  min,
  normalize,
  positionGeometry,
  screenUV,
  select,
  varying,
  vec3,
  vec4,
} from "three/tsl";
import { MeshBasicNodeMaterial } from "three/webgpu";
import type { PuffUniforms } from "./puffUniforms";
import { lightPuff } from "./puffLight";
import { erf, readGlow, readPuff, scatterPuff, sizePuff } from "./puffNodes";

// Trails of ice or smoke, drawn as the eddies they are made of
// See docs/design/contrails.md

/**
 * How far out each puff's square is drawn, in widths: a Gaussian has 1 % of
 * its density left at three
 */
const PUFF_SIGMAS = 3;

/**
 * What is compiled into one puff material.
 * @internal
 */
export type PuffMaterialOptions = {
  uniforms: PuffUniforms;

  /** The puffs, from `createPuffTexture` */
  puffs: DataArrayTexture;

  /**
   * Whether lights near it light it too, from the texture's `GLOW_BLOCK`, and
   * the day's haze dims it
   */
  isLitNearby?: boolean;

  /**
   * The opaque scene, drawn in a pass of its own, for trails drawn in
   * another, as core's `createVolumePass` sets up. Left out, they read the frame
   * they are drawn into
   */
  backdrop?: SceneBackdrop;
};

/** What each pixel of a puff's square is given */
type PuffVaryings = {
  view: Vector3Node;
  centre: Vector3Node;
  sigma: FloatNode;
  ice: FloatNode;
  color: Vector3Node;
};

/**
 * A puff's square, facing the camera, wide enough for it seen off axis.
 * @param centre Its centre, in the camera's view space
 * @param sigma Its width
 * @returns Where this corner is
 */
const placeCorner = (centre: Vector3Node, sigma: FloatNode): Vector3Node => {
  const offAxis = min(centre.length().div(max(centre.z.negate(), 1e-3)), 2);
  const reach = sigma.mul(PUFF_SIGMAS).mul(offAxis);

  return centre.add(
    vec3(positionGeometry.xy.mul(reach), 0),
  ) as unknown as Vector3Node;
};

/**
 * The vertex stage: which puff, where it is, and the light it scatters.
 * @param options What the material is compiled for
 * @returns Where the corner is on the screen, and what its pixels are given
 */
const buildVertexStage = ({
  uniforms,
  puffs,
  isLitNearby = false,
}: PuffMaterialOptions) => {
  const puff = readPuff(puffs);
  const size = sizePuff(puff);
  const centre = scatterPuff(puff, size, uniforms.air);
  const sigma = puff.sigma.mul(size);

  const viewCentre = highpModelViewMatrix.mul(vec4(centre, 1))
    .xyz as unknown as Vector3Node;
  const view = placeCorner(viewCentre, sigma);

  // Its ice: the trail's, over the stretch of it the puff stands for, and
  // what the haze leaves to see of it
  const clear = isLitNearby
    ? exp(
        (uniforms.haze as unknown as Vector3Node)
          .mul(viewCentre.length())
          .negate(),
      )
    : vec3(1);
  const shown = dot(clear, vec3(1 / 3));
  const ice = puff.extinction.mul(puff.flown).mul(puff.massSeconds).mul(shown);
  const isDrawn = ice.greaterThan(1e-9);

  // Fog between it and the camera takes its share of what it scatters, and
  // puts its own colour in for the share of the backdrop it hides
  const fog = sceneFogFactor(uniforms.fog, max(viewCentre.z.negate(), 0));
  const lit = lightPuff(puff, centre, uniforms);
  const color = (isLitNearby ? lit.add(readGlow(puffs)) : lit)
    .mul(clear.div(max(shown, 1e-6)))
    .mul(fog.oneMinus())
    .add(vec3(uniforms.fog.color as unknown as Vector3Node).mul(fog));

  return {
    // A puff not drawn is put behind the camera, where nothing of it is
    position: select(
      isDrawn,
      cameraProjectionMatrix.mul(vec4(view, 1)),
      vec4(0, 0, 2, 1),
    ),
    varyings: {
      view: varying(view, "v_puff_view"),
      centre: varying(viewCentre, "v_puff_centre"),
      sigma: varying(sigma, "v_puff_sigma"),
      ice: varying(select(isDrawn, ice, float(0)), "v_puff_ice"),
      color: varying(color, "v_puff_color"),
    } as unknown as PuffVaryings,
  };
};

/**
 * How much of a puff's ice a ray meets: ∫ μ / (2π σ²)^3/2 exp(-r² / 2σ²) dt.
 * The miss sets the peak, the error functions the clipping at the camera and
 * the scene.
 * @param puff What the pixel is given
 * @param backdrop The opaque scene, if drawn in a pass of its own
 * @returns The optical depth
 */
const crossPuff = (puff: PuffVaryings, backdrop?: SceneBackdrop) => {
  const sigma = max(puff.sigma, 1e-4).toVar();
  const direction = normalize(puff.view).toVar();

  // Where the ray comes closest to the puff's centre, and how close
  const closest = dot(direction, puff.centre).toVar();
  const miss2 = max(dot(puff.centre, puff.centre).sub(closest.mul(closest)), 0);

  If(miss2.greaterThan(sigma.mul(sigma).mul(PUFF_SIGMAS * PUFF_SIGMAS)), () => {
    Discard();
  });

  // What of the ray is in front of the scene
  const end = wallViewZ(backdrop?.depth.sample(screenUV))
    .negate()
    .div(max(direction.z.negate(), 1e-6))
    .toVar();

  If(end.lessThanEqual(0), () => {
    Discard();
  });

  const scale = float(1).div(sigma.mul(Math.SQRT2));
  const crossing = erf(end.sub(closest).mul(scale)).sub(
    erf(closest.negate().mul(scale)),
  );

  return puff.ice
    .div(sigma.mul(sigma).mul(2 * Math.PI))
    .mul(exp(miss2.div(sigma.mul(sigma).mul(2)).negate()))
    .mul(crossing.mul(0.5));
};

/**
 * Build the material puffs are drawn with.
 * @param options Its uniforms and its textures
 * @returns The material
 * @internal
 */
export const createPuffMaterial = (
  options: PuffMaterialOptions,
): MeshBasicNodeMaterial => {
  const { position, varyings } = buildVertexStage(options);

  const radiance = Fn(() => {
    If(varyings.ice.lessThanEqual(1e-9), () => {
      Discard();
    });

    const depth = crossPuff(varyings, options.backdrop);
    const stopped = float(1).sub(exp(depth.negate())).toVar();

    If(stopped.lessThan(1e-4), () => {
      Discard();
    });

    return vec4(varyings.color.mul(stopped), stopped);
  });

  // Premultiplied: what the ice scatters, over what it lets through
  const material = new MeshBasicNodeMaterial({
    transparent: true,
    blending: CustomBlending,
    blendSrc: OneFactor,
    blendDst: OneMinusSrcAlphaFactor,
    blendSrcAlpha: OneFactor,
    blendDstAlpha: OneMinusSrcAlphaFactor,
    premultipliedAlpha: false,
    depthTest: false,
    depthWrite: false,
    side: DoubleSide,
    fog: false,
  });

  material.name = "PuffMaterial";
  material.vertexNode = position;
  material.colorNode = radiance();

  return material;
};
