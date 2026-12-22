import type { EffectProps } from "@aeronautic/core/react";
import type { ReactNode, Ref } from "react";
import type { WingVapor as Core } from "../WingVapor";
import type { WingVaporOptions, WingVaporSettings } from "../wingVaporOptions";

/**
 * What a `<WingVapor>`'s ref holds: the vapour itself, to drive every frame
 * or read its state.
 */
export type WingVaporHandle = Core;

/** Props for `<WingVapor>`: every `<group>` prop, its settings, and these. */
export type WingVaporProps = Omit<EffectProps, "children"> &
  WingVaporSettings &
  Pick<WingVaporOptions, "quality"> & {
    /** The vapour itself, to drive every frame or read its state */
    ref?: Ref<WingVaporHandle>;

    /**
     * The phenomena it draws, and a `<WingVaporCapture>` for its shape. Left
     * out, every phenomenon: `<WingVaporDefaults>`
     */
    children?: ReactNode;
  };
