import type { Ref } from "react";
import type { MeasuredAirframe } from "../measure";
import type { Mesh, Object3D } from "three";
import type {
  VaporQuality,
  VaporQualityName,
  VaporEffects,
  VaporLook,
  VaporAir,
  VaporFlight,
  VaporAirframe,
} from "../types";
import { type EffectProps } from "@aeronautic/core/react";
import type { WingVapor as Core } from "../WingVapor";

/**
 * What a `<WingVapor>`'s ref holds: the vapour itself, to drive every frame
 * or read its state.
 */
export type WingVaporHandle = Core;

/** Props for `<WingVapor>`: every `<group>` prop, and these. */
export type WingVaporProps = EffectProps & {
  /** The aircraft's wing and body, over a delta fighter's */
  airframe?: Partial<VaporAirframe>;

  /** How fast and at what angle of attack. Compared field by field */
  flight?: Partial<VaporFlight>;

  /** The altitude, the day and its humidity */
  air?: Partial<VaporAir>;

  /** The sun, the sky and the camera */
  look?: Partial<VaporLook>;

  /** Which phenomena to draw. Changing it rebuilds the material */
  effects?: Partial<VaporEffects>;

  /**
   * A model to measure the aircraft from, by six depth views: its wing
   * station by station and its planform and body, in place of `airframe`'s
   * shape. `airframe` still wins for whatever it gives. Captured when it
   * changes, a few milliseconds a frame: until then the vapour flies
   * `airframe` as given
   */
  capture?: Object3D | null;

  /**
   * Which of its meshes to measure. By default every visible one: leave out
   * the landing gear and the stores, which are not the shape the air flies
   * round
   */
  captureFilter?: (mesh: Mesh) => boolean;

  /**
   * A capture done ahead of time, in place of `capture`: from
   * `captureAirframe`, or baked to JSON with `serializeCapture` and read
   * back with `deserializeCapture`
   */
  measured?: MeasuredAirframe | null;

  /**
   * What a frame may spend: `"low"`, `"medium"`, `"high"` (the default) or
   * `"ultra"`, or `{ maxSteps }`, the most iterations one pixel's march may take
   */
  quality?: VaporQualityName | Partial<VaporQuality>;

  /** Called with the measurement once `capture` is measured */
  onCaptured?: (measured: MeasuredAirframe) => void;

  /**
   * Called if measuring `capture` fails; the vapour keeps flying `airframe`.
   * Left out, the error is logged
   */
  onCaptureError?: (error: unknown) => void;

  /** The vapour itself, to drive every frame or read its state */
  ref?: Ref<WingVaporHandle>;
};
