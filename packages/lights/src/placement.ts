import { type Vector3, Object3D } from "three";
import type { Lights } from "./Lights";
import type { PlacedBeam } from "./placed";
import { scratchMatrix, scratchVector } from "./scratch";
import type { LightMount } from "./types";

/**
 * The gear counts as down, for a lamp on it, at this much of its travel
 * @internal
 */
export const GEAR_DOWN = 0.999;

/**
 * How far in front of a light the scene may be and leave it seen: its lens
 * stands a few centimetres proud of what it sits on
 * @internal
 */
export const LENS_METERS = 0.05;

/**
 * A lamp's lens radius: a PAR-64's face is 20 cm across
 * @internal
 */
export const LAMP_LENS_METERS = 0.1;

/** Which way a node points: its -Z */
const NODE_FORWARD = [0, 0, -1] as const;

/**
 * Whether a mount is a position rather than a node.
 * @param at The mount
 * @returns Whether it is three numbers
 * @hot
 * @internal
 */
export const isPosition = (
  at: LightMount,
): at is readonly [number, number, number] => !(at instanceof Object3D);

/**
 * Hang a three light on its mount: on the node, or in the group where the
 * position says.
 * @param lights Whose it is
 * @param light The light
 * @param at Its mount
 * @internal
 */
export const hang = (lights: Lights, light: Object3D, at: LightMount) => {
  if (isPosition(at)) {
    light.position.set(...at);
    lights.group.add(light);
  } else {
    light.position.set(0, 0, 0);
    at.add(light);
  }
};

/**
 * Where a mount is in the world now.
 * @param lights Whose it is
 * @param at The mount
 * @param target Where to write it
 * @returns target
 * @hot
 * @internal
 */
export const mountPosition = (
  lights: Lights,
  at: LightMount,
  target: Vector3,
): Vector3 =>
  isPosition(at)
    ? target.fromArray(at).applyMatrix4(lights.group.matrixWorld)
    : target.setFromMatrixPosition(at.matrixWorld);

/**
 * The aircraft's axes in the world, from the group and the frame.
 * @param lights Whose they are
 * @hot
 * @internal
 */
export const placeAxes = (lights: Lights) => {
  scratchMatrix.multiplyMatrices(lights.group.matrixWorld, lights._frame);
  lights._aft.setFromMatrixColumn(scratchMatrix, 0).normalize();
  lights._up.setFromMatrixColumn(scratchMatrix, 1).normalize();
  lights._left.setFromMatrixColumn(scratchMatrix, 2).normalize();
};

/**
 * Where a beam points now, and its frame: across level with the aircraft's
 * wings, up square to it.
 * @param lights Whose it is
 * @param beam The beam
 * @hot
 * @internal
 */
export const placeBeam = (lights: Lights, beam: PlacedBeam) => {
  const { at, direction, along, across, up } = beam;

  if (isPosition(at)) {
    along
      .copy(direction ? scratchVector.fromArray(direction) : lights._forward)
      .transformDirection(lights.group.matrixWorld);
  } else {
    along
      .fromArray(direction ?? NODE_FORWARD)
      .transformDirection(at.matrixWorld);
  }

  across.crossVectors(lights._up, along);

  if (across.lengthSq() < 1e-8) across.crossVectors(lights._aft, along);

  across.normalize();
  up.crossVectors(along, across).normalize();
};
