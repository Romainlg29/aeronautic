import type { Ref } from "react";
import type {
  ContrailQuality,
  ContrailQualityName,
  ContrailFuel,
  ContrailFuelName,
  ContrailLook,
  ContrailAir,
  ContrailFlight,
  ContrailAirframe,
} from "../types";
import { type EffectProps } from "@aeronautic/core/react";
import type { Contrails as Core } from "../Contrails";

/**
 * What a `<Contrails>`'s ref holds: the trails themselves, to drive every
 * frame or read their state.
 */
export type ContrailsHandle = Core;

/** Props for `<Contrails>`: every `<group>` prop, and these. */
export type ContrailsProps = EffectProps & {
  /** The aircraft's mass, span, engines and where they are */
  airframe?: Partial<ContrailAirframe>;

  /** How fast, at what angles and what load. Compared field by field */
  flight?: Partial<ContrailFlight>;

  /** The altitude, the day and its humidity */
  air?: Partial<ContrailAir>;

  /** The sun and the sky */
  look?: Partial<ContrailLook>;

  /** What it burns: `"kerosene"` (the default), `"hydrogen"`, or the numbers */
  fuel?: ContrailFuelName | ContrailFuel;

  /** How many seconds of trail to draw. A minute by default */
  lengthSeconds?: number;

  /**
   * How finely: `"low"`, `"medium"`, `"high"` (the default) or `"ultra"`,
   * or `{ points, puffs }`
   */
  quality?: ContrailQualityName | Partial<ContrailQuality>;

  /** The trails themselves, to drive every frame or read their state */
  ref?: Ref<ContrailsHandle>;
};
