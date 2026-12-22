import type { Flight } from "@aeronautic/core";
import type { AfterburnerBackdrop, AfterburnerHooks } from "./afterburnerHooks";
import type {
  AfterburnerPreset,
  AfterburnerPresetName,
  AfterburnerQualityInput,
} from "./presets";
import { defaultAfterburnerProfile, type AfterburnerProfile } from "./types";

/**
 * What every plume of a batch shares and can change: the air, the camera, the
 * flame's build. Each one left out is at its preset's, or its default.
 */
export type AfterburnerBatchSettings = Partial<AfterburnerProfile> & {
  /** Whether to bend what is behind the plumes. Rebuilds the material */
  haze?: boolean;

  /** TSL to change what the plume is made of. Rebuilds the material */
  hooks?: AfterburnerHooks;

  /** Seconds of flame per second. 1 by default, real time */
  timeScale?: number;

  /**
   * How long, in seconds, a plume takes to follow its throttle: about as long
   * as a burner takes to light. Zero is at once
   */
  responseSeconds?: number;

  /** Plumes smaller than this share of the screen height are not drawn */
  minScreenFraction?: number;

  /** Past this, in metres, the eddies are dropped */
  detailDistanceMeters?: number;

  /** Past this, in metres, a plume is one sample */
  cheapDistanceMeters?: number;
};

/**
 * How a batch is set up: its settings, and what is fixed for its life.
 */
export type AfterburnerBatchOptions = AfterburnerBatchSettings & {
  /** Which look nozzles start from, and the settings it brings */
  preset?: AfterburnerPresetName | AfterburnerPreset;

  /** What a frame may spend. Only the octave count rebuilds the material */
  quality?: AfterburnerQualityInput;

  /** How many nozzles to make room for up front. It grows past this */
  capacity?: number;

  /**
   * The flight it reads every frame: its altitude, airspeed and day win over
   * the settings, and nozzles with a `throttleFrom` read their throttle from it
   */
  flight?: Flight | null;

  /**
   * The opaque scene drawn in a pass of its own, for plumes drawn in another,
   * as `createVolumePass` sets up. Fixed for the batch's life
   */
  backdrop?: AfterburnerBackdrop;
};

/**
 * Every setting of a batch at its default, before any preset.
 * @returns A new object
 * @example
 * ```tsx
 * import { defaultAfterburnerBatchSettings } from "@aeronautic/afterburner";
 *
 * console.log(defaultAfterburnerBatchSettings().responseSeconds); // 0.25
 * ```
 */
export const defaultAfterburnerBatchSettings = () => ({
  ...defaultAfterburnerProfile(),
  haze: true,
  hooks: undefined as AfterburnerHooks | undefined,
  timeScale: 1,
  responseSeconds: 0.25,
  minScreenFraction: 0.001,
  detailDistanceMeters: 900,
  cheapDistanceMeters: 3000,
});
