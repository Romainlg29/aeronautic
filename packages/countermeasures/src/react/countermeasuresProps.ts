import type { Ref } from "react";
import type { Program } from "../program";
import type { Chaff, ChaffName } from "../chaff";
import type { Flare, FlareName } from "../flare";
import type {
  CountermeasuresQuality,
  CountermeasuresQualityName,
  CountermeasuresLook,
  CountermeasuresAir,
  CountermeasuresFlight,
  CountermeasuresAirframe,
} from "../types";
import { type EffectProps } from "@aeronautic/core/react";
import type { Countermeasures as Core } from "../Countermeasures";

/**
 * What a `<Countermeasures>`'s ref holds: the countermeasures themselves,
 * to fire and drive every frame.
 */
export type CountermeasuresHandle = Core;

/** Props for `<Countermeasures>`: every `<group>` prop, and these. */
export type CountermeasuresProps = EffectProps & {
  /**
   * Where the dispensers are: positions in the group's frame, or the model's
   * nodes. Compared array by array, so keep them in a memo or a constant
   */
  airframe?: Partial<CountermeasuresAirframe>;

  /** The flare: a make's name, or the fields over the MJU-7's */
  flare?: FlareName | Partial<Flare>;

  /** The chaff: a payload's name, or the fields over the RR-178's */
  chaff?: ChaffName | Partial<Chaff>;

  /**
   * What firing lets go: the burst, the salvo, their intervals, and flares
   * or chaff
   */
  program?: Partial<Program>;

  /** How the aircraft moves through the air */
  flight?: Partial<CountermeasuresFlight>;

  /** The altitude and the day's visibility */
  air?: Partial<CountermeasuresAir>;

  /** The exposure, and the eye the glare is for */
  look?: Partial<CountermeasuresLook>;

  /**
   * Fires the program each time it changes: a counter to bump, say. Its
   * first value fires nothing
   */
  fire?: number;

  /**
   * How many flares and chaff clouds are drawn and light the scene:
   * `"low"`, `"medium"`, `"high"` (the default) or `"ultra"`, or
   * `{ flares, chaff, lights }`
   */
  quality?: CountermeasuresQualityName | Partial<CountermeasuresQuality>;

  /** The countermeasures themselves, to fire and drive every frame */
  ref?: Ref<CountermeasuresHandle>;
};
