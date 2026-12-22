import type { EffectProps } from "@aeronautic/core/react";
import type { ReactNode, Ref } from "react";
import type { Contrails as Core } from "../Contrails";
import type { ContrailsOptions, ContrailsSettings } from "../contrailsOptions";

/**
 * What a `<Contrails>`'s ref holds: the trails themselves, to drive every
 * frame or read their state.
 */
export type ContrailsHandle = Core;

/** Props for `<Contrails>`: every `<group>` prop, its settings, and these. */
export type ContrailsProps = Omit<EffectProps, "children"> &
  ContrailsSettings &
  Pick<ContrailsOptions, "quality"> & {
    /** The trails themselves, to drive every frame or read their state */
    ref?: Ref<ContrailsHandle>;

    /**
     * Its engines, as `<ContrailEngine>`s. Left out, a twin fighter's two:
     * `<ContrailsDefaults>`
     */
    children?: ReactNode;
  };
