import { EffectGroup, useStableValue } from "@aeronautic/core/react";
import { useLayoutEffect, useRef, type FC } from "react";
import type { Group } from "three";
import {
  defaultAirflowWork,
  type MountedWind,
} from "../airflow/airflowOptions";
import type { EngineSoundAirflowProps } from "./engineSoundProps";
import { useParentEngineSound } from "./engineSoundStore";

const DEFAULTS = defaultAirflowWork();

/**
 * The wind on the airframe of the `<EngineSound>` it sits in: its wing's edges,
 * its flaps, its gear and its open bays, as they are heard once the engines are
 * at idle.
 *
 * It is one source for the whole aircraft, where the group is. The gear and the
 * flaps are the flight's. By default it is a light fighter's.
 * @param props What the wind makes noise on, and how much of it is out
 * @returns The group
 * @example
 * ```tsx
 * import { EngineSound, EngineSoundAirflow } from "@aeronautic/engine-sound/react";
 *
 * // An airliner's main gear, down, with the engines unheard
 * export const Glide = () => (
 *   <EngineSound airspeedMetersPerSecond={80}>
 *     <EngineSoundAirflow
 *       gear={1}
 *       shape={[
 *         { kind: "surface", areaSquareMeters: 122, chordMeters: 3.6, leanRadians: 0 },
 *         { kind: "wheels", count: 4, diameterMeters: 1.17, with: "gear" },
 *         { kind: "leg", lengthMeters: 5, wheelMeters: 1.17, with: "gear" },
 *       ]}
 *     />
 *   </EngineSound>
 * );
 * ```
 */
export const EngineSoundAirflow: FC<EngineSoundAirflowProps> = ({
  shape,
  isClean,
  gear = DEFAULTS.gear,
  flaps = DEFAULTS.flaps,
  open = DEFAULTS.open,
  target,
  children,
  ...groupProps
}) => {
  const sound = useParentEngineSound("EngineSoundAirflow");
  const group = useRef<Group>(null);
  const mounted = useRef<MountedWind | null>(null);
  const airframe = useStableValue({ shape, isClean });

  // Read when the wind is put on: a change is written to it below
  const latest = useRef({ gear, flaps, open });

  latest.current = { gear, flaps, open };

  useLayoutEffect(() => {
    const wind = sound.addAirflow({
      ...airframe,
      ...latest.current,
      at: group.current!,
    });

    mounted.current = wind;

    return () => wind.remove();
  }, [sound, airframe, target]);

  useLayoutEffect(() => {
    if (!mounted.current) return;

    mounted.current.gear = gear;
    mounted.current.flaps = flaps;
    mounted.current.open = open;
  }, [gear, flaps, open]);

  return (
    <EffectGroup ref={group} target={target} {...groupProps}>
      {children}
    </EffectGroup>
  );
};
