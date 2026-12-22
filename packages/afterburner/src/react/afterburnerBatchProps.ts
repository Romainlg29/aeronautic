import type { Flight, VolumePass } from "@aeronautic/core";
import type { ReactNode, Ref } from "react";
import type {
  AfterburnerBatch as Batch,
  AfterburnerBatchOptions,
} from "../AfterburnerBatch";

/**
 * What an `<AfterburnerBatch>`'s ref holds: the batch itself, for its stats
 * or to drive it directly.
 */
export type AfterburnerBatchHandle = Batch;

/**
 * Props for `<AfterburnerBatch>`.
 */
export type AfterburnerBatchProps = Omit<
  AfterburnerBatchOptions,
  "capacity" | "backdrop" | "source"
> & {
  /**
   * A shared flight: its altitude, airspeed and day win over `profile`, and
   * the nozzles that follow the throttle run at its. By default the nearest
   * `<FlightProvider>`'s; null flies only the props
   */
  source?: Flight | null;

  /**
   * Draw the plumes in a pass of their own, from core's `createVolumePass`: at a
   * lower resolution, composited over the scene. Changing it rebuilds the
   * batch. By default the nearest `<VolumePassContext>`'s; null draws in the
   * scene itself
   */
  pass?: VolumePass | null;

  /** Seconds of flame per second, one being real time */
  timeScale?: number;

  /** How long, in seconds, a plume takes to follow its throttle. Zero is at once */
  responseSeconds?: number;

  /** Plumes smaller than this share of the screen height are not drawn */
  minScreenFraction?: number;

  /** Past this, in metres, the eddies are dropped */
  detailDistanceMeters?: number;

  /** Past this, a plume is one sample */
  cheapDistanceMeters?: number;

  /** The batch, for its stats or to drive it directly */
  ref?: Ref<AfterburnerBatchHandle>;

  children?: ReactNode;
};
