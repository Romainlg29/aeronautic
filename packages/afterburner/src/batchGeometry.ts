import {
  InstancedInterleavedBuffer,
  InstancedBufferGeometry,
  InterleavedBufferAttribute,
} from "three";
import type { AfterburnerBatch } from "./AfterburnerBatch";
import type { AfterburnerNozzle } from "./AfterburnerNozzle";
import { AFTERBURNER_ATTRIBUTES } from "./afterburnerAttributes";
import {
  STATIC_STRIDE,
  SHAPE,
  THERMO,
  OPTICS,
  writeColor,
  BAND,
  MOTION,
  OUTLINE,
  OUTLINE_FIT,
  DYNAMIC_STRIDE,
  PLACE,
  ROTATION,
} from "./batchLayout";
import { clampNozzleSquareness, nozzleOutlineFit } from "./nozzleOutline";

// Every plume in one batch, drawn as one instanced mesh in the scene
// See docs/design/afterburner.md

/** @internal */
export const HULL_SIDES = 10;

/**
 * Write everything about a nozzle a moving throttle cannot change.
 * @param batch Whose it is
 * @param nozzle The nozzle
 * @internal
 */
export const writeStatic = (
  batch: AfterburnerBatch,
  nozzle: AfterburnerNozzle,
) => {
  const params = nozzle._params;
  const scale = nozzle._scale;
  const array = batch._static.array;
  const offset = nozzle._slot * STATIC_STRIDE;

  // A scaled nozzle is a bigger engine: its lengths scale, and nothing else
  // does. Soot per metre is a concentration, the same in any size of plume
  array[offset + SHAPE] = params.nozzleRadiusMeters * scale;
  array[offset + SHAPE + 1] = params.exitMach;
  array[offset + SHAPE + 2] = params.pressureRatio;
  array[offset + SHAPE + 3] = nozzle._seed;

  array[offset + THERMO] = params.exitTemperatureKelvin;
  array[offset + THERMO + 1] = params.dryTemperatureKelvin;
  array[offset + THERMO + 2] = params.gamma;
  array[offset + THERMO + 3] = params.molarMassGramsPerMole;

  array[offset + OPTICS] = params.sootPerMeter;
  array[offset + OPTICS + 1] = params.sootSurvival;
  array[offset + OPTICS + 2] = params.particlesPerMeter;
  array[offset + OPTICS + 3] = params.particleAlbedo;

  writeColor(array, offset + BAND, params.bandColor, params.bandStrength);

  array[offset + MOTION] = params.turbulence;
  array[offset + MOTION + 1] = params.meander;
  array[offset + MOTION + 2] = params.refractionMeters * scale;
  array[offset + MOTION + 3] = params.afterburningKelvin;

  // The outline is a shape, the same at any size
  const squareness = clampNozzleSquareness(params.nozzleSquareness);
  const fit = nozzleOutlineFit(params.nozzleAspect, squareness);

  array[offset + OUTLINE] = Math.max(params.nozzleAspect, 1e-3);
  array[offset + OUTLINE + 1] = squareness;
  array[offset + OUTLINE + 2] = params.nozzleRoll;
  array[offset + OUTLINE + 3] = Math.max(params.nozzleOutlineLength, 0);

  array[offset + OUTLINE_FIT] = fit.areaScale;
  array[offset + OUTLINE_FIT + 1] = fit.reach;

  batch.markStatic(nozzle._slot);
};

/**
 * Make room for more nozzles, carrying the ones already written over.
 * @param batch Whose it is
 * @param capacity How many to hold
 * @internal
 */
export const grow = (batch: AfterburnerBatch, capacity: number) => {
  const staticBuffer = new InstancedInterleavedBuffer(
    new Float32Array(capacity * STATIC_STRIDE),
    STATIC_STRIDE,
  );

  const dynamicBuffer = new InstancedInterleavedBuffer(
    new Float32Array(capacity * DYNAMIC_STRIDE),
    DYNAMIC_STRIDE,
  );

  // Not marked dynamic: three sends a dynamic buffer whole at every draw,
  // whether it changed or not. `upload` sends the slots that did

  if (batch._capacity > 0) {
    staticBuffer.array.set(batch._static.array);
    dynamicBuffer.array.set(batch._dynamic.array);
  }

  batch._static = staticBuffer;
  batch._dynamic = dynamicBuffer;
  batch._capacity = capacity;

  // A new geometry rather than new attributes on the old one, so the
  // renderer sets the draw up again from scratch
  const previous = batch.mesh.geometry;
  const geometry = new InstancedBufferGeometry();

  geometry.setAttribute("position", previous.getAttribute("position"));
  geometry.setIndex(previous.getIndex());
  geometry.instanceCount = batch._nozzles.length;

  const names = AFTERBURNER_ATTRIBUTES;

  const attributes: [string, InstancedInterleavedBuffer, number][] = [
    [names.shape, staticBuffer, SHAPE],
    [names.thermo, staticBuffer, THERMO],
    [names.optics, staticBuffer, OPTICS],
    [names.band, staticBuffer, BAND],
    [names.motion, staticBuffer, MOTION],
    [names.outline, staticBuffer, OUTLINE],
    [names.outlineFit, staticBuffer, OUTLINE_FIT],
    [names.place, dynamicBuffer, PLACE],
    [names.rotation, dynamicBuffer, ROTATION],
  ];

  for (const [name, buffer, offset] of attributes) {
    geometry.setAttribute(
      name,
      new InterleavedBufferAttribute(buffer, 4, offset),
    );
  }

  batch.mesh.geometry = geometry;

  if (batch._nozzles.length > 0) {
    previous.dispose();
  }

  // Everything goes up again, into the new buffers
  if (batch._nozzles.length > 0) {
    batch.markStatic(0);
    batch.markStatic(batch._nozzles.length - 1);
    batch.markDynamic(0);
    batch.markDynamic(batch._nozzles.length - 1);
  }
};
