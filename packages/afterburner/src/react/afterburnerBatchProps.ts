import type { VolumeTarget } from "@aeronautic/core";
import type { ReactNode, Ref } from "react";
import type { AfterburnerBatch as Batch } from "../AfterburnerBatch";
import type { AfterburnerBatchOptions } from "../afterburnerBatchOptions";

/**
 * What an `<AfterburnerBatch>`'s ref holds: the batch itself, for its stats
 * or to drive it directly.
 */
export type AfterburnerBatchHandle = Batch;

/**
 * Props for `<AfterburnerBatch>`: its settings, and these. Its `flight` is the
 * nearest `<FlightProvider>`'s by default; null flies only the props.
 */
export type AfterburnerBatchProps = Omit<
  AfterburnerBatchOptions,
  "capacity" | "backdrop"
> & {
  /**
   * Draw the plumes in a pass of their own, from core's `createVolumePass`: at a
   * lower resolution, composited over the scene. Changing it rebuilds the
   * batch. By default the nearest `<Volumes>`'s; null draws in the scene itself
   */
  pass?: VolumeTarget | null;

  /** The batch, for its stats or to drive it directly */
  ref?: Ref<AfterburnerBatchHandle>;

  /** Its nozzles, as `<Afterburner>`s at any depth */
  children?: ReactNode;
};
