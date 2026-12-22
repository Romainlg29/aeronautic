import type { EffectProps } from "@aeronautic/core/react";
import type { ReactNode, Ref } from "react";
import type { Countermeasures as Core } from "../Countermeasures";
import type {
  CountermeasuresOptions,
  CountermeasuresSettings,
} from "../countermeasuresOptions";

/**
 * What a `<Countermeasures>`'s ref holds: the countermeasures themselves, to
 * `fire()` or read what is in the air.
 */
export type CountermeasuresHandle = Core;

/**
 * Props for `<Countermeasures>`: every `<group>` prop, its settings, and
 * these.
 */
export type CountermeasuresProps = Omit<EffectProps, "children"> &
  CountermeasuresSettings &
  Pick<CountermeasuresOptions, "quality"> & {
    /** The countermeasures themselves, to `fire()` */
    ref?: Ref<CountermeasuresHandle>;

    /**
     * Its dispensers, as `<CountermeasuresDispenser>`s, and what fires them.
     * Left out, a fighter's two: `<CountermeasuresDefaults>`
     */
    children?: ReactNode;
  };
