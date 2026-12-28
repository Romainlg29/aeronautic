import {
  EffectGroup,
  splitSettings,
  useStableValue,
  useThrust,
} from "@aeronautic/core/react";
import { useLayoutEffect, useRef, type FC } from "react";
import type { Group } from "three";
import { resolveEngineSound } from "../engine";
import type { MountedNozzle } from "../engineSoundOptions";
import { EngineSoundBoom } from "./EngineSoundBoom";
import type { EngineSoundNozzleProps } from "./engineSoundProps";
import { useParentEngineSound } from "./engineSoundStore";

const PARAMS = resolveEngineSound();

const LEFT = [-0.75, 0.05, 7] as const;
const RIGHT = [0.75, 0.05, 7] as const;

/**
 * One engine of the `<EngineSound>` it sits in, its nozzle where the group is.
 * Inside an `<AirframeEngine>` it sits on that engine's exhaust and runs at its
 * throttle.
 *
 * It takes the afterburner's names for the exhaust, so the same settings can go
 * to both.
 * @param props Where it is, what it is and how hard it runs
 * @returns The group
 * @example
 * ```tsx
 * import { EngineSound, EngineSoundNozzle } from "@aeronautic/engine-sound/react";
 *
 * export const Airliner = () => (
 *   <EngineSound>
 *     <EngineSoundNozzle preset="airliner" position={[-5.7, -1, 0]} />
 *     <EngineSoundNozzle preset="airliner" position={[5.7, -1, 0]} />
 *   </EngineSound>
 * );
 * ```
 */
export const EngineSoundNozzle: FC<EngineSoundNozzleProps> = ({
  target: givenTarget,
  preset,
  throttle: givenThrottle,
  on = true,
  children,
  ...rest
}) => {
  const [params, groupProps] = splitSettings(PARAMS, rest);
  const sound = useParentEngineSound("EngineSoundNozzle");
  const thrust = useThrust();
  const target = givenTarget === undefined ? thrust?.anchor : givenTarget;
  const throttle = givenThrottle ?? thrust?.throttle;
  const group = useRef<Group>(null);
  const nozzle = useRef<MountedNozzle | null>(null);
  const engine = useStableValue({ ...params, preset });

  // Read when the engine is put on: a change is written to it below
  const latest = useRef({ on, throttle });

  latest.current = { on, throttle };

  useLayoutEffect(() => {
    const mounted = sound.addNozzle({
      ...engine,
      ...latest.current,
      at: group.current!,
    });

    nozzle.current = mounted;

    return () => mounted.remove();
  }, [sound, engine, target]);

  useLayoutEffect(() => {
    if (!nozzle.current) return;

    nozzle.current.on = on;
    nozzle.current.throttle = throttle ?? ((values) => values.throttle);
  }, [on, throttle]);

  return (
    <EffectGroup ref={group} target={target} {...groupProps}>
      {children}
    </EffectGroup>
  );
};

/**
 * What an `<EngineSound>` has when it is given no children: a twin fighter's
 * two engines, side by side, and its sonic boom.
 * @returns Two `<EngineSoundNozzle>`s and an `<EngineSoundBoom>`
 * @example
 * ```tsx
 * import {
 *   EngineSound,
 *   EngineSoundDefaults,
 * } from "@aeronautic/engine-sound/react";
 *
 * export const Fighter = () => (
 *   <EngineSound>
 *     <EngineSoundDefaults />
 *   </EngineSound>
 * );
 * ```
 */
export const EngineSoundDefaults: FC = () => (
  <>
    <EngineSoundNozzle position={LEFT} />
    <EngineSoundNozzle position={RIGHT} />
    <EngineSoundBoom />
  </>
);
