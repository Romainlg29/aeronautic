import type { SceneBackdrop, Vector3Node } from "@aeronautic/core";
import type { DataTexture } from "three";
import {
  Discard,
  Fn,
  If,
  cameraProjectionMatrix,
  highpModelViewMatrix,
  positionGeometry,
  varying,
  vec3,
  vec4,
} from "three/tsl";
import {
  BackSide,
  CustomBlending,
  MeshBasicNodeMaterial,
  OneFactor,
  OneMinusSrcAlphaFactor,
} from "three/webgpu";
import { marchVapor } from "./material/march";
import { materialNodes } from "./material/materialNodes";
import { readViewRay } from "./material/viewRay";
import type { VaporEffects } from "./types";
import type { VaporUniforms } from "./vaporUniforms";

/** What is compiled into one vapour material. */
export type VaporMaterialOptions = {
  uniforms: VaporUniforms;

  /** How much water condenses, from `createVaporTable` */
  table: DataTexture;

  /** The wing's tables, from `createShapeTexture` */
  shape: DataTexture;

  /** The tip vortices' trails, from `createTrailTexture` */
  trails: DataTexture;

  effects: VaporEffects;

  /**
   * The opaque scene, drawn in a pass of its own, for vapour drawn in another
   * by core's `createVolumePass`. The frame it is drawn into by default
   */
  backdrop?: SceneBackdrop;
};

/** Premultiplied: what the vapour scatters, over what it lets through */
const premultiplied = () => {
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
    side: BackSide,
    fog: false,
  });

  material.name = "WingVaporMaterial";

  return material;
};

/**
 * Build the material one aircraft's vapour is drawn with: one box round
 * everything that can fog, marched where the pressure is low enough.
 * @param options Its uniforms, its table and which parts it draws
 * @returns The material
 * @example
 * ```tsx
 * import { type VaporMaterialOptions, createVaporMaterial } from "@aeronautic/wing-vapor/nodes";
 * import { Mesh, BoxGeometry } from "three";
 *
 * declare const options: VaporMaterialOptions;
 *
 * const mesh = new Mesh(new BoxGeometry(), createVaporMaterial(options));
 *
 * mesh.frustumCulled = false;
 * ```
 */
export const createVaporMaterial = (
  options: VaporMaterialOptions,
): MeshBasicNodeMaterial => {
  const nodes = materialNodes(options.uniforms);
  const { boxMin, boxMax } = nodes;

  // The unit box opened to the field's bounds. The mesh's own matrix is the
  // airframe's frame, rigid and in metres
  const local = boxMin.add(
    positionGeometry.add(0.5).mul(boxMax.sub(boxMin)),
  ) as unknown as Vector3Node;
  const view = highpModelViewMatrix.mul(vec4(local, 1))
    .xyz as unknown as Vector3Node;
  const localHere = varying(local, "v_vapor_local") as unknown as Vector3Node;
  const viewHere = varying(view, "v_vapor_view") as unknown as Vector3Node;

  const radiance = Fn(() => {
    const ray = readViewRay(nodes, localHere, viewHere, options.backdrop);
    const { light, transmittance, fogged } = marchVapor({
      options,
      nodes,
      ray,
    });
    const coverage = transmittance.oneMinus();

    If(coverage.lessThan(1e-4), () => {
      Discard();
    });

    // The fog the vapour stands in front of, which the blend takes out of
    // what is behind: with the scene's own it makes the fog the camera sees
    return vec4(
      light
        .mul(nodes.exposure)
        .add(vec3(nodes.fog.color as unknown as Vector3Node).mul(fogged)),
      coverage,
    );
  });

  const material = premultiplied();

  material.vertexNode = cameraProjectionMatrix.mul(vec4(view, 1));
  material.colorNode = radiance();

  return material;
};
