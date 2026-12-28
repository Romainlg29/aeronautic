import {
  EffectGroup,
  splitSettings,
  useStableValue,
} from "@aeronautic/core/react";
import { useLayoutEffect, useRef, type FC } from "react";
import type { Group } from "three";
import {
  defaultPropeller,
  defaultRotor,
  type MountedPropeller,
  type MountedRotor,
} from "../blades/bladeOptions";
import type {
  EngineSoundPropellerProps,
  EngineSoundRotorProps,
} from "./engineSoundProps";
import { useParentEngineSound } from "./engineSoundStore";

const PROPELLER = defaultPropeller();
const ROTOR = defaultRotor();

/**
 * One propeller of the `<EngineSound>` it sits in, its hub where the group is.
 * The engine that turns it is not heard, only its blades.
 *
 * Its speed, its thrust and its power are each a number, or a function that
 * reads it from the flight. By default it is a light aircraft's at full power.
 * @param props Where it is, its blades and what they do
 * @returns The group
 * @example
 * ```tsx
 * import { EngineSound, EngineSoundPropeller } from "@aeronautic/engine-sound/react";
 *
 * // A light aircraft's, its power by the throttle
 * export const LightAircraft = () => (
 *   <EngineSound fullScaleDecibels={120}>
 *     <EngineSoundPropeller
 *       position={[0, 0, -2]}
 *       radiusMeters={0.95}
 *       blades={2}
 *       rotorSpeedRadiansPerSecond={({ throttle }) => 80 + 180 * throttle}
 *       thrustNewtons={({ throttle }) => 1900 * throttle}
 *       shaftPowerWatts={({ throttle }) => 119_000 * throttle}
 *     />
 *   </EngineSound>
 * );
 * ```
 */
export const EngineSoundPropeller: FC<EngineSoundPropellerProps> = ({
  target,
  forward,
  children,
  ...rest
}) => {
  const [given, groupProps] = splitSettings(PROPELLER, rest);
  const {
    rotorSpeedRadiansPerSecond = PROPELLER.rotorSpeedRadiansPerSecond,
    thrustNewtons = PROPELLER.thrustNewtons,
    shaftPowerWatts = PROPELLER.shaftPowerWatts,
    ...blades
  } = given;
  const sound = useParentEngineSound("EngineSoundPropeller");
  const group = useRef<Group>(null);
  const mounted = useRef<MountedPropeller | null>(null);
  const shape = useStableValue({ ...blades, forward });
  const work = { rotorSpeedRadiansPerSecond, thrustNewtons, shaftPowerWatts };

  // Read when the propeller is put on: a change is written to it below
  const latest = useRef(work);

  latest.current = work;

  useLayoutEffect(() => {
    const propeller = sound.addPropeller({
      ...shape,
      ...latest.current,
      at: group.current!,
    });

    mounted.current = propeller;

    return () => propeller.remove();
  }, [sound, shape, target]);

  useLayoutEffect(() => {
    if (!mounted.current) return;

    mounted.current.rotorSpeedRadiansPerSecond = rotorSpeedRadiansPerSecond;
    mounted.current.thrustNewtons = thrustNewtons;
    mounted.current.shaftPowerWatts = shaftPowerWatts;
  }, [rotorSpeedRadiansPerSecond, thrustNewtons, shaftPowerWatts]);

  return (
    <EffectGroup ref={group} target={target} {...groupProps}>
      {children}
    </EffectGroup>
  );
};

/**
 * One rotor of a helicopter whose `<EngineSound>` it sits in, its hub where the
 * group is. It takes the names of `@aeronautic/rotor`'s `<Rotor>`, so the same
 * settings can go to both. By default it is a UH-60's main rotor.
 *
 * A tail rotor is another, its `up` to the side.
 * @param props Where it is, its blades and what they hold up
 * @returns The group
 * @example
 * ```tsx
 * import { EngineSound, EngineSoundRotor } from "@aeronautic/engine-sound/react";
 *
 * // A UH-60's two
 * export const Helicopter = () => (
 *   <EngineSound fullScaleDecibels={120}>
 *     <EngineSoundRotor position={[0, 3.8, 0]} />
 *     <EngineSoundRotor
 *       position={[0.35, 3.9, 9.8]}
 *       up={[1, 0, 0]}
 *       radiusMeters={1.68}
 *       chordMeters={0.25}
 *       massKilograms={400}
 *       rotorSpeedRadiansPerSecond={124}
 *     />
 *   </EngineSound>
 * );
 * ```
 */
export const EngineSoundRotor: FC<EngineSoundRotorProps> = ({
  target,
  up,
  children,
  ...rest
}) => {
  const [given, groupProps] = splitSettings(ROTOR, rest);
  const {
    rotorSpeedRadiansPerSecond = ROTOR.rotorSpeedRadiansPerSecond,
    massKilograms = ROTOR.massKilograms,
    ...blades
  } = given;
  const sound = useParentEngineSound("EngineSoundRotor");
  const group = useRef<Group>(null);
  const mounted = useRef<MountedRotor | null>(null);
  const shape = useStableValue({ ...blades, up });
  const work = { rotorSpeedRadiansPerSecond, massKilograms };
  const latest = useRef(work);

  latest.current = work;

  useLayoutEffect(() => {
    const rotor = sound.addRotor({
      ...shape,
      ...latest.current,
      at: group.current!,
    });

    mounted.current = rotor;

    return () => rotor.remove();
  }, [sound, shape, target]);

  useLayoutEffect(() => {
    if (!mounted.current) return;

    mounted.current.rotorSpeedRadiansPerSecond = rotorSpeedRadiansPerSecond;
    mounted.current.massKilograms = massKilograms;
  }, [rotorSpeedRadiansPerSecond, massKilograms]);

  return (
    <EffectGroup ref={group} target={target} {...groupProps}>
      {children}
    </EffectGroup>
  );
};
