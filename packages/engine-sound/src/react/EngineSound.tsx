import { effectClock } from "@aeronautic/core";
import {
  EffectGroup,
  splitSettings,
  useEffectFlight,
  useFlownInstance,
  useFrameOrder,
  useInstance,
  useSettings,
} from "@aeronautic/core/react";
import { useFrame } from "@react-three/fiber";
import { useImperativeHandle, useLayoutEffect, useRef, type FC } from "react";
import type { Group } from "three";
import { EngineSound as Core } from "../EngineSound";
import { defaultEngineSoundSettings } from "../engineSoundOptions";
import { EngineSoundDefaults } from "./EngineSoundNozzle";
import type { EngineSoundProps } from "./engineSoundProps";
import { EngineSoundStoreProvider } from "./engineSoundStore";
import { useEars, useResumeOnGesture } from "./useEars";

const SETTINGS = defaultEngineSoundSettings();
const DEFAULT_PARTS = <EngineSoundDefaults />;

/**
 * One aircraft's engines, heard from the camera: the `<EngineSoundNozzle>`s
 * inside it, its `<EngineSoundPropeller>`s or `<EngineSoundRotor>`s, and the
 * `<EngineSoundBoom>` of its airframe. It starts with the page's first click
 * or key press, as browsers ask.
 * @param props The volume, the day, and the flight if no provider gives it
 * @returns The group
 * @example
 * ```tsx
 * import { EngineSound, EngineSoundNozzle } from "@aeronautic/engine-sound/react";
 *
 * export const Engines = ({ throttle }: { throttle: number }) => (
 *   <EngineSound throttle={throttle} volume={0.8}>
 *     <EngineSoundNozzle position={[-0.75, 0, 7]} />
 *     <EngineSoundNozzle position={[0.75, 0, 7]} />
 *   </EngineSound>
 * );
 * ```
 */
export const EngineSound: FC<EngineSoundProps> = ({
  target,
  forward,
  up,
  flight: givenFlight,
  listener,
  ref,
  children = DEFAULT_PARTS,
  ...rest
}) => {
  const [settings, groupProps] = splitSettings(SETTINGS, rest);
  const flight = useEffectFlight(givenFlight);
  const group = useRef<Group>(null);
  const sound = useInstance(() => new Core(settings), []);

  // After the flight model, which writes the flight at -2
  const order = useFrameOrder(0);

  // A new target is a new group: follow it
  useLayoutEffect(() => {
    sound.object = group.current;
  }, [sound, target]);

  useSettings(sound, settings);
  useFlownInstance(sound, { forward, up }, flight);
  useEars(sound, listener);
  useResumeOnGesture(sound);
  useImperativeHandle(ref, () => sound, [sound]);

  useFrame((_unused, deltaSeconds) => {
    sound.update(deltaSeconds * effectClock.timeScale);
  }, order);

  return (
    <EffectGroup ref={group} target={target} {...groupProps}>
      <EngineSoundStoreProvider instance={sound}>
        {children}
      </EngineSoundStoreProvider>
    </EffectGroup>
  );
};
