import type { Vector4Node, Vector3Node, FloatNode } from "@aeronautic/core";
import {
  max,
  vec3,
  float,
  smoothstep,
  step,
  clamp,
  mix,
  dot,
  exp,
} from "three/tsl";
import { blackbody } from "../nodes/blackbody";
import { plumeFrame } from "../nodes/plumeShape";
import { type PlumeContext, PLUME_EPSILON } from "../nodes/plumeTypes";
import { LUMINANCE } from "./luminance";

// How far up the jet pipe the last turbine stage stands, in nozzle radii
const TURBINE_DEPTH = 2;

// How brightly the pipe's wall glows, against the turbine at its end: the
// liner is hot all the way down, a little cooler by the lip
const PIPE_GLOW_LIP = 0.55;

const PIPE_GLOW = 0.8;

type AddExitGlowInput = {
  vGlow: Vector4Node;
  origin: Vector3Node;
  direction: Vector3Node;
  context: PlumeContext;
  sceneT: FloatNode;
  light: Vector3Node;
  transmittance: Vector3Node;
  fogAt: (distance: FloatNode) => FloatNode;
};

/**
 * What shows up the nozzle: the turbine and pipe dry, and the flame lit.
 * @internal
 */
export const addExitGlow = ({
  vGlow,
  origin,
  direction,
  context,
  sceneT,
  light,
  transmittance,
  fogAt,
}: AddExitGlowInput) => {
  const exitRadius = max(vGlow.y, PLUME_EPSILON);

  // Where the ray crosses the exit plane, and where it would meet the
  // turbine deep behind it
  const toExit = origin.x.div(direction.x.negate());
  const toTurbine = origin.x
    .add(exitRadius.mul(TURBINE_DEPTH))
    .div(direction.x.negate());

  // Measured against the nozzle's outline, as the plume is at its lip:
  // the pipe is the exit's shape all the way up
  const across = (distance: FloatNode) =>
    plumeFrame(
      vec3(0, origin.yz.add(direction.yz.mul(distance))),
      context,
    ).radial.div(exitRadius);

  const atExit = across(toExit);
  const atTurbine = across(toTurbine);

  // Through the lip, and nothing opaque in the way
  const throughLip = float(1)
    .sub(smoothstep(0.97, 1, atExit))
    .mul(step(0, toExit))
    .mul(step(toExit, sceneT));

  // The blades glow, the hub less, and as the view tilts the disc slides
  // behind the lip until only the pipe's wall is left
  const blades = smoothstep(0.25, 0.5, atTurbine).mul(0.5).add(0.5);
  const turbine = float(1)
    .sub(smoothstep(0.85, 1, atTurbine))
    .mul(blades);

  // A ray that misses the turbine meets the pipe's wall, hotter the deeper it
  // goes. How deep, from where it crosses the radius between the two
  const deep = clamp(
    float(1)
      .sub(atExit)
      .div(max(atTurbine.sub(atExit), PLUME_EPSILON)),
    0,
    1,
  );

  const wall = mix(float(PIPE_GLOW_LIP), float(PIPE_GLOW), deep);

  const seen = mix(wall, float(1), turbine).mul(throughLip);

  // The hardware runs at about the gas's own temperature, and its colour
  // is that blackbody's, held at a luminance of one
  const hue = blackbody(vGlow.z);
  const tint = hue.div(max(dot(hue, vec3(...LUMINANCE)), 1e-6));

  // The flame is its own blackbody, as black as the soot a ray crosses
  // in it: up the pipe to the turbine, or across to the wall, whichever
  // it meets first. Looking straight up the tail, the most
  const path = max(toTurbine.sub(toExit), 0).mul(deep);
  const flame = hue
    .mul(float(1).sub(exp(vGlow.w.mul(path).negate())))
    .mul(throughLip);

  light.addAssign(
    transmittance
      .mul(tint.mul(vGlow.x).mul(seen).add(flame))
      .mul(fogAt(toExit).oneMinus()),
  );
};
