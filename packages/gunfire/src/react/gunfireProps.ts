import type { EffectProps } from "@aeronautic/core/react";
import type { ReactNode, Ref } from "react";
import type { Gunfire as Core } from "../Gunfire";
import type { GunfireOptions } from "../gunfireOptions";
import type { GunfireSettings } from "../gunfireSettings";

/** What a `<Gunfire>`'s ref holds: the class itself, to `start()` and `stop()`. */
export type GunfireHandle = Core;

/** Props for `<Gunfire>`: a `<group>`'s, its settings, and these. */
export type GunfireProps = Omit<EffectProps, "children"> &
  GunfireSettings &
  Pick<GunfireOptions, "quality" | "stopTracer"> & {
    /** The guns themselves, to `start()`, `stop()` or `burst()` */
    ref?: Ref<GunfireHandle>;

    /**
     * Its muzzles, as `<GunfireMuzzle>`s, and what fires them. Left out,
     * `<GunfireDefaults>`
     */
    children?: ReactNode;
  };
