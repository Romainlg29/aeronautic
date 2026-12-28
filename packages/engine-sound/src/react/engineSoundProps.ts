import type { EffectPartProps, EffectProps } from "@aeronautic/core/react";
import type { ReactNode, Ref } from "react";
import type { AudioListener } from "three";
import type { EngineSound as Core } from "../EngineSound";
import type { EngineSoundBoomOptions } from "../boom/boomOptions";
import type { EngineSoundParams, EngineSoundPresetName } from "../engine";
import type {
  EngineSoundSettings,
  EngineThrottle,
} from "../engineSoundOptions";

/**
 * What an `<EngineSound>`'s ref holds: the sound itself, to resume, reset or
 * read.
 */
export type EngineSoundHandle = Core;

/** Props for `<EngineSound>`: every `<group>` prop, its settings, and these. */
export type EngineSoundProps = Omit<EffectProps, "children" | "pass"> &
  EngineSoundSettings & {
    /**
     * The ears. By default the `AudioListener` on the canvas's camera, put
     * there if there is none; null is silence
     */
    listener?: AudioListener | null;

    /** The sound itself */
    ref?: Ref<EngineSoundHandle>;

    /**
     * The engines, `<EngineSoundNozzle>`s, and the `<EngineSoundBoom>`, at any
     * depth. By default `<EngineSoundDefaults>`, a fighter's
     */
    children?: ReactNode;
  };

/** Props for `<EngineSoundBoom>`: the airframe's, and what hears it. */
export type EngineSoundBoomProps = EngineSoundBoomOptions;

/** Props for `<EngineSoundNozzle>`: a `<group>`'s, and the engine's. */
export type EngineSoundNozzleProps = Omit<EffectPartProps, "children"> &
  Partial<EngineSoundParams> & {
    /** Which engine to start from. `fighter` by default */
    preset?: EngineSoundPresetName;

    /**
     * 0 idle, 1 military power, 1.1 full reheat, or a function that reads it
     * from the flight. By default the throttle of the `<AirframeEngine>` round
     * it, or the flight's
     */
    throttle?: EngineThrottle;

    /** Whether it runs at all. Yes by default */
    on?: boolean;

    children?: ReactNode;
  };
