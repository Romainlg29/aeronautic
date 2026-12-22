import type { FlightValues } from "@aeronautic/core";
import type { Object3D } from "three";
import type { NozzleSchedule } from "../mix";
import type { SurfaceSide } from "../surfaceTypes";

/**
 * How far a nozzle turns one way and the other, in degrees of the part.
 */
export type VectoringLimit = { readonly min: number; readonly max: number };

/**
 * What a nozzle can do for thrust vectoring.
 */
export type Vectoring = {
  /** Its pitch limits, or null if it has none */
  readonly pitch: VectoringLimit | null;
  readonly yaw: VectoringLimit | null;

  /** `ellipse` when pitch and yaw share one round limit */
  readonly shape: "ellipse" | "box";

  /** The model's own gimbal, one put in by code, or none */
  readonly gimbal: "model" | "virtual" | null;
};

/**
 * How an engine is driven.
 */
export type EngineOptions = {
  /** The engine on this side. Left out, it takes every nozzle part there is */
  side?: SurfaceSide;

  /** Its throttle, 0 idle to 1.1 full reheat. The flight's by default */
  throttle?: (values: Readonly<FlightValues>) => number;

  /**
   * Turn the nozzle with the stick and the pedals. On when the model has a
   * gimbal. Numbers cap each axis, in degrees, within the model's limits; on
   * a model with no gimbal, they give it one with those limits (10 degrees
   * each by default)
   */
  vectoring?: boolean | { pitch?: number; yaw?: number };

  /** The pitch it vectors for, -1 to 1, nose up positive. The stick's by default */
  pitch?: (values: Readonly<FlightValues>) => number;

  /** The yaw it vectors for, -1 to 1, nose right positive. The pedals' by default */
  yaw?: (values: Readonly<FlightValues>) => number;

  /** How open the petals are at idle, military and reheat, 0 to 1 */
  nozzle?: Partial<NozzleSchedule>;

  /**
   * Where the exhaust leaves: a node, or an anchor's name. By default the
   * anchor of `fx_kind` `exhaust` on its side, or one named for the exhaust
   */
  anchor?: Object3D | string;

  /** How fast the gimbal turns, in degrees a second */
  rate?: number;

  /**
   * Called in the frame the nozzle turns, with where the exhaust points: up
   * and right of straight aft, in degrees
   */
  onVector?: (pitchDegrees: number, yawDegrees: number) => void;
};
