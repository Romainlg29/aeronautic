import type { EffectProps } from "@aeronautic/core/react";
import type { ReactNode, Ref } from "react";
import type { Lights as Core } from "../Lights";
import type { LightsOptions, LightsSettings } from "../lightsOptions";

/**
 * What a `<Lights>`'s ref holds: the lights themselves, to drive every frame.
 */
export type LightsHandle = Core;

/** Props for `<Lights>`: every `<group>` prop, its settings, and these. */
export type LightsProps = Omit<EffectProps, "children"> &
  LightsSettings &
  Pick<LightsOptions, "quality"> & {
    /** The lights themselves, to drive every frame */
    ref?: Ref<LightsHandle>;

    /**
     * The lights: `<NavigationLight>`s, `<AntiCollisionLight>`s and
     * `<LandingLight>`s, at any depth
     */
    children?: ReactNode;
  };
