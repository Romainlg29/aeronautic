import { useStableValue } from "@aeronautic/core/react";
import { useLayoutEffect, useRef, type FC } from "react";
import type { EngineSoundBoomProps } from "./engineSoundProps";
import { useParentEngineSound } from "./engineSoundStore";

/**
 * The sonic boom of the aircraft whose `<EngineSound>` it sits in: heard once,
 * as the shock wave of an aircraft faster than sound goes by the listener.
 *
 * It is the whole aircraft's, so it has no position. By default it is a light
 * fighter's.
 * @param props The airframe's size or shape, its mass, and what to call when it is heard
 * @returns Nothing to draw
 * @example
 * ```tsx
 * import {
 *   EngineSound,
 *   EngineSoundBoom,
 *   EngineSoundNozzle,
 * } from "@aeronautic/engine-sound/react";
 *
 * export const Concorde = () => (
 *   <EngineSound>
 *     <EngineSoundNozzle position={[-5, -1, 20]} />
 *     <EngineSoundNozzle position={[5, -1, 20]} />
 *     <EngineSoundBoom
 *       lengthMeters={62}
 *       crossSectionSquareMeters={16}
 *       massKilograms={130_000}
 *     />
 *   </EngineSound>
 * );
 * ```
 */
export const EngineSoundBoom: FC<EngineSoundBoomProps> = ({
  onBoom,
  ...rest
}) => {
  const sound = useParentEngineSound("EngineSoundBoom");
  const airframe = useStableValue(rest);

  // The newest callback, without putting the boom on again for each render
  const latest = useRef(onBoom);

  useLayoutEffect(() => {
    latest.current = onBoom;
  }, [onBoom]);

  useLayoutEffect(() => {
    sound.setBoom({
      ...airframe,
      onBoom: (boom) => latest.current?.(boom),
    });

    return () => sound.setBoom(null);
  }, [sound, airframe]);

  return null;
};
