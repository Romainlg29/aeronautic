import type { FloatNode, Vector2Node, BooleanNode } from "@aeronautic/core";
import { max, smoothstep, If, vec3, mix, float, exp2, select } from "three/tsl";
import { PLUME_EDDY_REACH } from "../../plumeProfile";
import { volumeTurbulence, signed } from "../noise";
import { streaked } from "../plumeShape";
import {
  type PlumeJetNodes,
  type PlumeFrame,
  type PlumeProfileNodes,
  type PlumeContext,
  type PlumeFieldOptions,
  PLUME_EPSILON,
} from "../plumeTypes";

type PushByEddiesInput = {
  radial: FloatNode;
  jet: PlumeJetNodes;
  core: FloatNode;
  halfWidth: FloatNode;
  layer: FloatNode;
  footprint: Vector2Node;
  turbulent: BooleanNode;
  frame: PlumeFrame;
  time: FloatNode;
  profile: PlumeProfileNodes;
  context: PlumeContext;
  lateral: Vector2Node;
  options: PlumeFieldOptions;
};

// The push is a mixing length model: the length times the local gradient, so it
// is strongest in the shear layer, where the gradient is

/**
 * The profile, pushed about by up to a fraction of the mixing layer.
 * @internal
 */
export const pushByEddies = ({
  radial,
  jet,
  core,
  halfWidth,
  layer,
  footprint,
  turbulent,
  frame,
  time,
  profile,
  context,
  lateral,
  options,
}: PushByEddiesInput) => {
  const displaced = radial.toVar();

  // The potential core: gas that has not met the air yet. A cone, the full nozzle
  // at the lip and a point at the end of the core: the hot, bright flame a
  // fighter shows
  const coreRadius = jet.radius.mul(core.oneMinus()).toVar();

  // Across the mixing layer the gas falls from the core's to half of it at the
  // half-width, and on out as a Gaussian. Past the core this is the far
  // field's Gaussian in the half-width; at the lip a step at the lip line
  const shearWidth = max(
    halfWidth.sub(coreRadius),
    jet.radius.mul(0.04),
  ).toVar();

  // The eddies only show where they move the profile: deep in the core, or
  // past where it has fallen to nothing, however far they push the point it is
  // the same, and the noise is the dearest part of a sample
  const push = jet.turbulence.mul(layer).mul(PLUME_EDDY_REACH);

  const reachesLayer = radial
    .add(push)
    .greaterThan(coreRadius)
    .and(radial.sub(push).lessThan(coreRadius.add(shearWidth.mul(3))));

  // Eddies a third of the layer across, growing with it downstream
  const eddy = layer.mul(0.3).add(jet.radius.mul(0.03)).toVar();

  // A step wider than an eddy cannot resolve one, and past 1.2 eddies the
  // noise would be blended out entirely, so it is not fetched
  const blur = smoothstep(0.35, 1.2, footprint.x.div(eddy)).toVar();

  If(turbulent.and(reachesLayer).and(blur.lessThan(1)), () => {
    const along = frame.station
      .sub(time.mul(jet.velocity).mul(0.6))
      .div(streaked(eddy.mul(profile.eddyStretch), frame, context));

    const flow = vec3(along, lateral.div(eddy)).add(jet.seed);

    const raw =
      options.hooks?.turbulence?.(flow, { ...frame, context }) ??
      volumeTurbulence(flow, options.octaves);

    const eddies = mix(raw, float(0.5), blur);

    displaced.addAssign(
      signed(eddies).mul(jet.turbulence).mul(layer).mul(PLUME_EDDY_REACH),
    );
  });

  return { displaced, coreRadius, shearWidth };
};

type MixGasInput = {
  displaced: FloatNode;
  halfWidth: FloatNode;
  coreRadius: FloatNode;
  shearWidth: FloatNode;
  jet: PlumeJetNodes;
  x: FloatNode;
  centre: FloatNode;
  profile: PlumeProfileNodes;
};

/**
 * How much exhaust is in the air here, and how hot the mix is.
 * @internal
 */
export const mixGas = ({
  displaced,
  halfWidth,
  coreRadius,
  shearWidth,
  jet,
  x,
  centre,
  profile,
}: MixGasInput) => {
  const across = max(displaced, 0).div(max(halfWidth, PLUME_EPSILON)).toVar();

  const intoLayer = max(displaced.sub(coreRadius), 0).div(shearWidth);

  const profileShape = exp2(intoLayer.mul(intoLayer).negate());

  // Faded out over the last part of the reach, and nothing upstream of the lip
  const window = smoothstep(jet.reach, jet.reach.mul(0.7), x).mul(
    select(x.lessThan(0), float(0), float(1)),
  );

  const mixture = centre.mul(profileShape).mul(window).toVar();

  const ambient = profile.air.temperatureKelvin;

  const spacing = max(jet.shockSpacing, PLUME_EPSILON);

  // Upstream of the first disk the exhaust is still expanding from the exit
  // plane: hotter and denser than the jet it becomes. Next to nothing at sea
  // level, and most of what a rocket high up shows
  const expanding = float(1)
    .sub(smoothstep(0, max(jet.firstDisk.mul(spacing), PLUME_EPSILON), x))
    .toVar();

  const coreTemperature = mix(
    jet.temperature,
    max(jet.lipTemperature, jet.temperature),
    expanding,
  );

  // Mixed: exhaust and air in proportion, and the fuel the exhaust still
  // carries burning where it meets the air, peaking at an even mix. The
  // friction slowing the jet heats it there too, with the same shape
  const mixed = ambient
    .add(coreTemperature.sub(ambient).mul(mixture))
    .add(jet.afterburning.mul(mixture).mul(mixture.oneMinus()).mul(4))
    .toVar();

  return { spacing, expanding, mixture, mixed, ambient, across };
};
