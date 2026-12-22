import type { FloatNode } from "@aeronautic/core";
import {
  MeshBasicNodeMaterial,
  CustomBlending,
  OneFactor,
  OneMinusSrcAlphaFactor,
  BackSide,
} from "three/webgpu";
import type {
  AfterburnerMaterialOptions,
  AfterburnerMaterial,
} from "./afterburnerHooks";
import {
  createAfterburnerUniforms,
  writeAfterburnerProfile,
} from "./afterburnerUniforms";
import { buildVertexStage, createRadiance } from "./material/stages";
import type { PlumeProfileNodes } from "./nodes/plumeTypes";
import {
  defaultAfterburnerProfile,
  defaultAfterburnerQuality,
  type AfterburnerProfile,
} from "./types";

// The plumes, drawn as proxy hulls in one instanced draw call
// See docs/design/afterburner.md

/** The material the plumes are drawn with, over what they let through. */
const createPremultipliedMaterial = () => {
  return new MeshBasicNodeMaterial({
    transparent: true,
    blending: CustomBlending,
    blendSrc: OneFactor,
    blendDst: OneMinusSrcAlphaFactor,
    blendSrcAlpha: OneFactor,
    blendDstAlpha: OneMinusSrcAlphaFactor,
    // The radiance is premultiplied already. Three's own flag would multiply it
    // by the coverage again, and a clean plume, emitting but covering nothing,
    // would vanish
    premultipliedAlpha: false,
    depthTest: false,
    depthWrite: false,
    side: BackSide,
    fog: false,
  });
};

/**
 * Build the material every plume in one batch is drawn with.
 * @param options What is compiled in
 * @returns The material, and its uniforms
 * @example
 * ```tsx
 * import { createAfterburnerMaterial, defaultAfterburnerProfile } from "@aeronautic/afterburner";
 *
 * const { material, setProfile } = createAfterburnerMaterial({ haze: false });
 *
 * setProfile({ ...defaultAfterburnerProfile(), exposure: 2 });
 * console.log(material.name);
 * ```
 */
export const createAfterburnerMaterial = (
  options: AfterburnerMaterialOptions = {},
): AfterburnerMaterial => {
  const {
    profile: initial = defaultAfterburnerProfile(),
    octaves = defaultAfterburnerQuality().turbulenceOctaves,
    haze = true,
    hooks,
    backdrop,
  } = options;

  const uniforms = options.uniforms ?? createAfterburnerUniforms(initial);

  const setProfile = (profile: AfterburnerProfile) =>
    writeAfterburnerProfile(uniforms, profile);

  if (options.uniforms === undefined) {
    setProfile(initial);
  }

  const profileNodes = {
    ...uniforms.profile,
    air: uniforms.air,
  } as unknown as PlumeProfileNodes;
  const time = uniforms.time as unknown as FloatNode;

  const vertexStage = buildVertexStage({ profileNodes, uniforms, hooks });
  const radiance = createRadiance(
    { profileNodes, time, uniforms, hooks, backdrop, octaves, haze },
    vertexStage,
  );

  // Premultiplied: what the plume emits, over what it lets through
  const material = createPremultipliedMaterial();

  material.name = "AfterburnerMaterial";
  material.vertexNode = vertexStage.vertex;
  material.colorNode = radiance();

  return { material, uniforms, setProfile };
};
