import type { Flight, SceneBackdrop } from "@aeronautic/core";
import type { Object3D } from "three";
import type {
  VaporAir,
  VaporAirframe,
  VaporEffects,
  VaporFlight,
  VaporLook,
  VaporQuality,
  VaporQualityName,
} from "./types";
import type { WingShape } from "./wingShape";

/**
 * Where the airframe's frame sits on the object it follows.
 */
export type WingVaporFrame = {
  /**
   * Its origin, in the object's frame: where the airframe's stations are
   * measured from
   */
  position?: readonly [number, number, number];

  /** Which way the aircraft flies, in the object's frame. By default -Z */
  forward?: readonly [number, number, number];

  /** Which way is up for it. By default +Y */
  up?: readonly [number, number, number];
};

/**
 * How one aircraft's vapour is set up. Every group over its defaults.
 */
export type WingVaporOptions = {
  airframe?: Partial<VaporAirframe>;
  flight?: Partial<VaporFlight>;
  air?: Partial<VaporAir>;
  look?: Partial<VaporLook>;

  /** Which phenomena to draw. Compiled in */
  effects?: Partial<VaporEffects>;

  /**
   * What it follows: the aircraft's model, or any node of it. None: the
   * world's origin, or wherever `frame` puts it
   */
  object?: Object3D | null;

  frame?: WingVaporFrame;

  /**
   * The wing as a table, from `captureAirframe`, in place of the airframe's
   * trapezoid
   */
  shape?: WingShape | null;

  /** What a frame may spend: a preset's name, or the fields. `high` by default */
  quality?: VaporQualityName | Partial<VaporQuality>;

  /**
   * The opaque scene drawn in a pass of its own, for vapour drawn in another,
   * as core's `createVolumePass` sets up: put `mesh` in `pass.scene` and give
   * `pass.backdrop` here. Fixed for the vapour's life
   */
  backdrop?: SceneBackdrop;

  /**
   * A shared flight to read the airspeed, the angles, the altitude and the
   * day from, every frame. What it gives wins over `flight` and `air`
   */
  source?: Flight | null;
};
