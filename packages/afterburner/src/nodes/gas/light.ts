import type { FloatNode, Vector3Node } from "@aeronautic/core";
import { smoothstep, mix, float, vec3, exp, min, If } from "three/tsl";
import { REFERENCE_TEMPERATURE_KELVIN } from "../../blackbody";
import { PLUME_SOOT_FLAME_KELVIN } from "../../plumeProfile";
import {
  plumeSunDepth,
  SUN_MULTIPLE_SHARE,
  SUN_MULTIPLE_THINNING,
} from "../plumeSun";
import type {
  PlumeJetNodes,
  PlumeContext,
  PlumeProfileNodes,
  PlumeFrame,
} from "../plumeTypes";

// What soot's absorption is in each primary, over what it is at 550 nm
// Soot absorbs as one over the wavelength, and sRGB's primaries sit near 610,
// 550 and 465 nm, so it is more opaque to blue: smoke reddens what it hides
const SOOT_SPECTRUM: [number, number, number] = [550 / 610, 1, 550 / 465];

type GlowGasInput = {
  shocked: FloatNode;
  jet: PlumeJetNodes;
  dense: FloatNode;
  mixture: FloatNode;
  context: PlumeContext;
  temperature: FloatNode;
  profile: PlumeProfileNodes;
};

// Soot shows only where it is hot enough to glow. Below that all but the share
// surviving into the far plume is burnt out, not cold soot darkening the sky

/**
 * What the gas absorbs and emits, at its temperature.
 * @internal
 */
export const glowGas = ({
  shocked,
  jet,
  dense,
  mixture,
  context,
  temperature,
  profile,
}: GlowGasInput) => {
  const flame = smoothstep(...PLUME_SOOT_FLAME_KELVIN, shocked);

  const soot = jet.soot
    .mul(dense)
    .mul(mixture)
    .mul(mix(jet.sootSurvival, float(1), flame));

  const particles = jet.particles.mul(dense).mul(mixture);

  const sootRgb = vec3(...SOOT_SPECTRUM).mul(soot);

  const absorption = sootRgb.add(particles.mul(jet.albedo.oneMinus()));
  const extinction = sootRgb.add(particles);

  // Thermal emission: whatever absorbs, emits, at the local temperature
  const thermal = absorption.mul(context.blackbody(temperature));

  // Band emission from the radicals, climbing steeply with temperature
  const activated = exp(
    min(
      profile.activationKelvin.mul(
        float(1 / REFERENCE_TEMPERATURE_KELVIN).sub(float(1).div(temperature)),
      ),
      6,
    ),
  );

  const band = jet.bandColor
    .mul(jet.bandStrength)
    .mul(dense)
    .mul(mixture)
    .mul(activated);

  return { particles, thermal, band, extinction };
};

type ScatterLightInput = {
  profile: PlumeProfileNodes;
  context: PlumeContext;
  jet: PlumeJetNodes;
  dense: FloatNode;
  frame: PlumeFrame;
  particles: FloatNode;
};

/**
 * The sky and the sun, scattered by whatever is white in the plume.
 * @internal
 */
export const scatterLight = ({
  profile,
  context,
  jet,
  dense,
  frame,
  particles,
}: ScatterLightInput) => {
  const lighting = vec3(profile.skyLight).toVar();

  // And the sun, from one way, through whatever of the plume is between
  const sun = context.sun;

  if (sun) {
    If(
      profile.sunLight.greaterThan(0).and(jet.particles.greaterThan(0)),
      () => {
        // The extinction the plume has on its axis here, as the profile across
        // it is measured from: what the gas holds when it is all exhaust
        const axisSoot = jet.soot
          .mul(dense)
          .mul(frame.centre)
          .mul(mix(jet.sootSurvival, float(1), frame.centre));

        const axis = vec3(...SOOT_SPECTRUM)
          .mul(axisSoot)
          .add(jet.particles.mul(dense).mul(frame.centre));

        const depth = plumeSunDepth(
          frame,
          axis as unknown as Vector3Node,
          sun.direction,
        );

        const direct = exp(depth.negate()).mul(
          sun.phase.mul(1 - SUN_MULTIPLE_SHARE),
        );

        const leaked = exp(depth.mul(-SUN_MULTIPLE_THINNING)).mul(
          SUN_MULTIPLE_SHARE,
        );

        lighting.addAssign(direct.add(leaked).mul(profile.sunLight));
      },
    );
  }

  return lighting.mul(particles.mul(jet.albedo));
};
