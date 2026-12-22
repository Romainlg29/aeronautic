import { nozzleOutlineFit } from "../nozzleOutline";
import {
  clamp,
  smoothstep,
  burnerLightOff,
  PLUME_IDLE_GLOW,
  plumeAdaptation,
  plumeExtent,
  jetHalfWidth,
} from "../plumeProfile";
import type { AfterburnerParams, AfterburnerProfile } from "../types";
import type { JetState } from "./jetTypes";

type DrawnReachInput = {
  velocityMetersPerSecond: number;
  airspeed: number;
  gamma: number;
  gasConstant: number;
  temperatureKelvin: number;
  ambientKelvin: number;
  afterburningKelvin: number;
  coreLengthMeters: number;
  visibleExcess: number;
  params: AfterburnerParams;
  sootFormed: number;
  sootSurvival: number;
  thinning: number;
  spreadFar: number;
  radiusMeters: number;
  firstDisk: number;
  shockSpacingMeters: number;
  profile: AfterburnerProfile;
  scale: number;
};

/**
 * How far the plume is worth drawing.
 * @internal
 */
export const drawnReach = ({
  velocityMetersPerSecond,
  airspeed,
  gamma,
  gasConstant,
  temperatureKelvin,
  ambientKelvin,
  afterburningKelvin,
  coreLengthMeters,
  visibleExcess,
  params,
  sootFormed,
  sootSurvival,
  thinning,
  spreadFar,
  radiusMeters,
  firstDisk,
  shockSpacingMeters,
  profile,
  scale,
}: DrawnReachInput) => {
  const excessSpeed = Math.max(velocityMetersPerSecond - airspeed, 0);

  // What the friction slowing the jet gives back as heat, at an even mix: a
  // share f of jet keeps f of its kinetic energy but moves at f of its speed,
  // and the rest, f(1 - f), is heat (Crocco and Busemann)
  const kineticKelvin =
    (excessSpeed * excessSpeed * (gamma - 1)) / (8 * gamma * gasConstant);

  const hottestExcess =
    Math.max(temperatureKelvin - ambientKelvin, 0) +
    4 * (afterburningKelvin + kineticKelvin);

  // Where the axis has cooled below what glows, its excess falling as x_c / x
  const thermalMeters =
    coreLengthMeters /
    Math.max(visibleExcess / Math.max(hottestExcess, 1e-3), 1e-3);

  // ...or for a smoky one, the full length: the far field's optical depth is
  // the same at every station, the smoke spreading exactly as it dilutes
  // Only the soot that survives burning out in the mixing layer gets that far
  const extinction =
    (Math.max(params.sootPerMeter, 0) * sootFormed * sootSurvival +
      Math.max(params.particlesPerMeter, 0)) *
    thinning;

  const smokeDepth = extinction * coreLengthMeters * spreadFar * 2.13;

  // Never short of the first disk and the cell behind it, which high up
  // stands far down a ballooning plume and is the brightest thing in it
  const shortestMeters = Math.max(
    8 * radiusMeters,
    (firstDisk + 1.5) * shockSpacingMeters,
  );

  const longestMeters = Math.max(
    profile.maxLengthD * 2 * params.nozzleRadiusMeters * scale,
    shortestMeters,
  );

  const reachMeters = clamp(
    Math.max(thermalMeters, smoothstep(0.01, 0.06, smokeDepth) * longestMeters),
    shortestMeters,
    longestMeters,
  );

  return { kineticKelvin, reachMeters };
};

type PipeGlowInput = {
  burner: number;
  breathes: number;
  setting: number;
  profile: AfterburnerProfile;
  params: AfterburnerParams;
  sootFormed: number;
  exitTemperatureKelvin: number;
};

// The camera only opens up for a burner it can see: dry, there is only the
// glow, and that is drawn at the exposure the burner is

/**
 * What shows up the pipe, and how far a camera opens up for it.
 * @internal
 */
export const pipeGlow = ({
  burner,
  breathes,
  setting,
  profile,
  params,
  sootFormed,
  exitTemperatureKelvin,
}: PipeGlowInput) => {
  const lighting = burnerLightOff(burner);

  const glow =
    (breathes *
      (1 - lighting) *
      (PLUME_IDLE_GLOW + (1 - PLUME_IDLE_GLOW) * setting) *
      Math.max(profile.dryGlow, 0)) /
    Math.max(profile.exposure, 1e-6);

  // Once the burner lights, the pipe is full of its flame: the soot it makes,
  // still at the exit plane's density
  const pipeFlame =
    breathes * lighting * Math.max(params.sootPerMeter, 0) * sootFormed;

  const adaptation = plumeAdaptation(
    exitTemperatureKelvin,
    params.exitTemperatureKelvin,
    profile.adaptation * lighting,
  );

  return { glow, pipeFlame, adaptation };
};

/**
 * How wide the field is at each end: a shaped exit reaches past a round one.
 * @internal
 */
export const writeOuter = (
  state: JetState,
  params: AfterburnerParams,
): JetState => {
  const { reach } = nozzleOutlineFit(
    params.nozzleAspect,
    params.nozzleSquareness,
  );
  const extent = plumeExtent(params) * Math.max(reach, 1);

  state.outerNearMeters = state.radiusMeters * extent;
  state.outerFarMeters = jetHalfWidth(state.reachMeters, state) * extent;

  return state;
};
