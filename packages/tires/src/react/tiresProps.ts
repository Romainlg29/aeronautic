import type { EffectProps } from "@aeronautic/core/react";
import type { ReactNode, Ref } from "react";
import type { Tires } from "../Tires";
import type { TiresOptions, TiresSettings } from "../tiresOptions";

/** What a `<Tires>`'s ref holds: the class, to `clear()` or read its state. */
export type TiresHandle = Tires;

/**
 * Props for `<Tires>`: every `<group>` prop, its settings, and these.
 */
export type TiresProps = Omit<EffectProps, "children" | "forward" | "up"> &
  TiresSettings &
  Pick<TiresOptions, "quality"> & {
    /** The class itself */
    ref?: Ref<TiresHandle>;

    /**
     * Its tires, as `<Tire>`s. Left out, a fighter's three: `<TiresDefaults>`
     */
    children?: ReactNode;
  };
