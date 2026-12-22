import type { Vector3Node, FloatNode, Vector4Node } from "@aeronautic/core";
import { varying, vec4, mix, float, cos, sin, vec3 } from "three/tsl";
import type { AfterburnerHooks } from "../afterburnerHooks";
import type { plumeJet } from "../nodes/plumeJet";
import type { readInstance } from "./instance";

type CarryJetInput = Pick<
  ReturnType<typeof readInstance>,
  "optics" | "band" | "motion" | "shape" | "outline" | "outlineFit"
> & {
  cameraFromNozzle: Vector3Node;
  lod: FloatNode;
  local: Vector3Node;
  view: Vector3Node;
  jet: ReturnType<typeof plumeJet>;
  outerFar: FloatNode;
  budget: FloatNode;
  reach: FloatNode;
};

const carry = (value: Vector4Node, name: string): Vector4Node =>
  varying(value, name) as unknown as Vector4Node;

/**
 * What the fragment reads of the jet, once per vertex.
 * @internal
 */
export const carryJet = (input: CarryJetInput) => {
  const { cameraFromNozzle, local, jet, optics, band, motion, shape } = input;
  const { outline, outlineFit } = input;

  return {
    vOrigin: carry(vec4(cameraFromNozzle, input.lod), "vOrigin"),
    vDir: carry(vec4(local.sub(cameraFromNozzle), input.view.z), "vDir"),

    vJet: carry(
      vec4(jet.radius, jet.coreLength, jet.reach, jet.velocity),
      "vJet",
    ),
    vHeat: carry(
      vec4(
        jet.temperature,
        jet.afterburning.add(jet.kinetic),
        jet.shockHeat,
        jet.shockLength,
      ),
      "vHeat",
    ),
    vCell: carry(
      vec4(jet.shockSpacing, jet.firstDisk, jet.spreadNear, jet.spreadFar),
      "vCell",
    ),
    // The soot as this engine makes it in this air
    vOptics: carry(
      vec4(optics.x.mul(jet.sootFormed), optics.y, optics.z, optics.w),
      "vOptics",
    ),
    vExit: carry(
      vec4(
        jet.lipTemperature,
        jet.compression,
        jet.sootSurvival,
        jet.adaptation,
      ),
      "vExit",
    ),
    // The radicals are the reheat's flame: a dry turbine leaves none, having
    // burnt its fuel out long before the nozzle. A rocket's is always burning
    vBand: carry(
      vec4(band.rgb, band.a.mul(mix(float(1), jet.burner, jet.breathes))),
      "vBand",
    ),
    vMisc: carry(vec4(motion.x, motion.y, motion.z, shape.w), "vMisc"),
    vOuter: carry(
      vec4(input.outerFar, jet.reheat, input.budget, jet.thinning),
      "vOuter",
    ),
    vOutline: carry(
      vec4(cos(outline.z), sin(outline.z), outline.x, outline.y),
      "vOutline",
    ),
    vOutlineFit: varying(
      vec3(outlineFit.x, input.reach, outline.w),
      "vOutlineFit",
    ) as unknown as Vector3Node,
    // What shows up the nozzle: the turbine and pipe dry, at the temperature
    // they are built for, and the flame lit
    vGlow: carry(
      vec4(jet.glow, shape.x, jet.glowTemperature, jet.pipeFlame),
      "vGlow",
    ),
  };
};

type JetVaryings = ReturnType<typeof carryJet>;

/**
 * The jet as the fragment reads it back from the varyings.
 * @internal
 */
export const readJet = (
  varyings: JetVaryings,
  hooks: AfterburnerHooks | undefined,
) => {
  return {
    radius: varyings.vJet.x,
    coreLength: varyings.vJet.y,
    reach: varyings.vJet.z,
    velocity: varyings.vJet.w,

    temperature: varyings.vHeat.x,
    afterburning: varyings.vHeat.y,
    reheat: varyings.vOuter.y,
    thinning: varyings.vOuter.w,
    lipTemperature: varyings.vExit.x,
    compression: varyings.vExit.y,
    shockHeat: varyings.vHeat.z,
    shockLength: varyings.vHeat.w,

    shockSpacing: varyings.vCell.x,
    firstDisk: varyings.vCell.y,
    spreadNear: varyings.vCell.z,
    spreadFar: varyings.vCell.w,

    soot: varyings.vOptics.x,
    sootSurvival: varyings.vExit.z,
    particles: varyings.vOptics.z,
    albedo: varyings.vOptics.w,

    bandColor: varyings.vBand.rgb,
    bandStrength: varyings.vBand.a,

    glow: varyings.vGlow.x,

    turbulence: varyings.vMisc.x,
    meander: varyings.vMisc.y,
    refraction: varyings.vMisc.z,
    seed: varyings.vMisc.w,

    outerRadius: varyings.vOuter.x,

    outline: {
      roll: varyings.vOutline.xy,
      aspect: varyings.vOutline.z,
      squareness: varyings.vOutline.w,
      areaScale: varyings.vOutlineFit.x,
      reach: varyings.vOutlineFit.y,
      length: varyings.vOutlineFit.z,
      radius: hooks?.outline?.radius,
    },
  };
};
