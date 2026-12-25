import type { EffectProps } from "@aeronautic/core/react";
import type { ReactNode, Ref } from "react";
import type { Rotor as Core } from "../Rotor";
import type { RotorOptions, RotorSettings } from "../rotorOptions";

/**
 * What a `<Rotor>`'s ref holds: the rotor itself, to read its `state`, hold
 * its `azimuthRadians` or ask how it moves the air.
 */
export type RotorHandle = Core;

/** Props for `<Rotor>`: every `<group>` prop, its settings, and these. */
export type RotorProps = Omit<EffectProps, "children"> &
  RotorSettings &
  Pick<RotorOptions, "quality"> & {
    /** The rotor itself */
    ref?: Ref<RotorHandle>;

    /**
     * What of it is drawn: `<RotorBlades>`, `<RotorTipVortices>` and
     * `<RotorOutwash>`. Left out, all three: `<RotorDefaults>`
     */
    children?: ReactNode;
  };
