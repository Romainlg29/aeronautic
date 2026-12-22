import type { FloatNode } from "@aeronautic/core";
import { max, clamp, smoothstep, min, mix, float, exp } from "three/tsl";
import {
  PLUME_MIN_REHEAT,
  PLUME_IDLE_GLOW,
  PLUME_PHOTOPIC_KELVIN,
  PLUME_MAX_ADAPTATION,
  PLUME_FIELD_EXTENT,
  PLUME_EDDY_REACH,
} from "../../plumeProfile";
import type { PlumeEngineNodes, PlumeProfileNodes } from "../plumeTypes";

type DrawnReachInput = {
  afterburning: FloatNode;
  breathes: FloatNode;
  velocity: FloatNode;
  airspeed: FloatNode;
  gamma: FloatNode;
  gasConstant: FloatNode;
  temperature: FloatNode;
  ambient: FloatNode;
  coreLength: FloatNode;
  visibleExcess: FloatNode;
  engine: PlumeEngineNodes;
  sootFormed: FloatNode;
  sootSurvival: FloatNode;
  thinning: FloatNode;
  spreadFar: FloatNode;
  radius: FloatNode;
  firstDisk: FloatNode;
  shockSpacing: FloatNode;
  profile: PlumeProfileNodes;
};

/**
 * How far the plume is worth drawing.
 * @internal
 */
export const drawnReach = ({
  afterburning,
  breathes,
  velocity,
  airspeed,
  gamma,
  gasConstant,
  temperature,
  ambient,
  coreLength,
  visibleExcess,
  engine,
  sootFormed,
  sootSurvival,
  thinning,
  spreadFar,
  radius,
  firstDisk,
  shockSpacing,
  profile,
}: DrawnReachInput) => {
  const reheat = afterburning.mul(breathes);

  // What the friction slowing the jet gives back as heat, at an even mix: a share
  // f of jet moves at f of its speed, and f(1 - f) of its kinetic energy is heat
  // (Crocco and Busemann). Mirrors `jetState`
  const excessSpeed = max(velocity.sub(airspeed), 0);
  const kinetic = excessSpeed
    .mul(excessSpeed)
    .mul(gamma.sub(1))
    .div(gamma.mul(gasConstant).mul(8));

  const hottestExcess = max(temperature.sub(ambient), 0).add(
    afterburning.add(kinetic).mul(4),
  );

  const thermal = coreLength.div(
    max(visibleExcess.div(max(hottestExcess, 1e-3)), 1e-3),
  );

  const extinction = max(engine.soot, 0)
    .mul(sootFormed)
    .mul(sootSurvival)
    .add(max(engine.particles, 0))
    .mul(thinning);

  const smokeDepth = extinction.mul(coreLength).mul(spreadFar).mul(2.13);

  // Never short of the first disk and the cell behind it, which high up
  // stands far down a ballooning plume and is the brightest thing in it
  const shortest = max(radius.mul(8), firstDisk.add(1.5).mul(shockSpacing));

  const longest = max(
    profile.maxLengthD.mul(engine.nozzleRadius).mul(2),
    shortest,
  );

  const reach = clamp(
    max(thermal, smoothstep(0.01, 0.06, smokeDepth).mul(longest)),
    shortest,
    longest,
  );

  return { reach, kinetic, reheat };
};

type PipeGlowInput = {
  burner: FloatNode;
  breathes: FloatNode;
  throttle: FloatNode;
  profile: PlumeProfileNodes;
  engine: PlumeEngineNodes;
  sootFormed: FloatNode;
  exitTemperature: FloatNode;
  exitStagnation: FloatNode;
};

// The camera only opens up for a burner it can see. Dry, there is only the
// glow, drawn at the exposure the burner is

/**
 * What shows up the pipe, and how far a camera opens up for it.
 * @internal
 */
export const pipeGlow = ({
  burner,
  breathes,
  throttle,
  profile,
  engine,
  sootFormed,
  exitTemperature,
  exitStagnation,
}: PipeGlowInput) => {
  const lighting = min(burner.div(PLUME_MIN_REHEAT), 1);

  const glow = breathes
    .mul(lighting.oneMinus())
    .mul(mix(float(PLUME_IDLE_GLOW), float(1), throttle))
    .mul(max(profile.dryGlow, 0))
    .div(max(profile.exposure, 1e-6));

  // And once the burner lights, the pipe is full of its flame, burning at the
  // gas's stagnation temperature
  const pipeFlame = breathes
    .mul(lighting)
    .mul(max(engine.soot, 0))
    .mul(sootFormed);
  const pipeTemperature = exitTemperature.mul(exitStagnation);

  // What the pipe glows at: its hardware dry, its flame lit
  const glowTemperature = mix(exitTemperature, pipeTemperature, lighting);

  // How far the camera opens up for a burner dimmer than at full power
  const adaptation = clamp(
    exp(
      clamp(profile.adaptation, 0, 1)
        .mul(lighting)
        .mul(PLUME_PHOTOPIC_KELVIN)
        .mul(
          float(1)
            .div(max(exitTemperature, 1))
            .sub(float(1).div(max(engine.exitTemperature, 1))),
        ),
    ),
    1,
    PLUME_MAX_ADAPTATION,
  );

  return { adaptation, glow, pipeFlame, glowTemperature };
};

type FieldWidthInput = {
  engine: PlumeEngineNodes;
  radius: FloatNode;
  spreadNear: FloatNode;
  spreadFar: FloatNode;
  reach: FloatNode;
  coreLength: FloatNode;
};

/**
 * How wide the field is at each end of the plume.
 * @internal
 */
export const fieldWidth = ({
  engine,
  radius,
  spreadNear,
  spreadFar,
  reach,
  coreLength,
}: FieldWidthInput) => {
  const extent = float(PLUME_FIELD_EXTENT)
    .add(max(engine.turbulence, 0).mul(PLUME_EDDY_REACH))
    .add(max(engine.meander, 0))
    .mul(1.05);

  const farWidth = radius
    .add(spreadNear.mul(min(reach, coreLength)))
    .add(spreadFar.mul(max(reach.sub(coreLength), 0)));

  return { outerNear: radius.mul(extent), outerFar: farWidth.mul(extent) };
};
