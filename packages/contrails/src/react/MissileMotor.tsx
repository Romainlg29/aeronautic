import {
  EffectGroup,
  splitSettings,
  useStableValue,
  type EffectPartProps,
} from "@aeronautic/core/react";
import { useLayoutEffect, useRef, type FC } from "react";
import type { Group } from "three";
import type { MotorTrail } from "../missile/MotorTrail";
import {
  defaultMissileMotorSettings,
  type MissileMotorSettings,
} from "../missile/propellants";
import { useParentMissileSmoke } from "./missileSmokeStore";

const SETTINGS = defaultMissileMotorSettings();

/**
 * Props for `<MissileMotor>`: a `<group>`'s, the `target` it is on, the motor,
 * and whether it is lit.
 */
export type MissileMotorProps = EffectPartProps &
  MissileMotorSettings & {
    /**
     * Whether it is lit. By default it is, from when it is mounted: false for
     * a missile still on its rail. Lit again, it is a new motor
     */
    lit?: boolean;
  };

/**
 * One missile's motor, in the `<MissileSmoke>` around it: put it at the
 * nozzle's exit, inside the missile. Its smoke stays when it unmounts.
 * @param props Where it is, what it burns, and whether it is lit
 * @returns The group
 * @example
 * ```tsx
 * import { MissileMotor, MissileSmoke } from "@aeronautic/contrails/react";
 *
 * export const Launch = ({ hasFired }: { hasFired: boolean }) => (
 *   <MissileSmoke>
 *     <group name="missile">
 *       <MissileMotor position={[0, 0, 1.5]} lit={hasFired} />
 *     </group>
 *   </MissileSmoke>
 * );
 * ```
 */
export const MissileMotor: FC<MissileMotorProps> = ({
  target,
  lit = true,
  ...rest
}) => {
  const [settings, groupProps] = splitSettings(SETTINGS, rest);
  const smoke = useParentMissileSmoke("MissileMotor");
  const group = useRef<Group>(null);
  const trail = useRef<MotorTrail | null>(null);
  const stableSettings = useStableValue(settings);
  const latest = useRef(stableSettings);

  // Changed as it burns: only a new target or a new launch is a new motor
  useLayoutEffect(() => {
    latest.current = stableSettings;
    trail.current?.setSettings(stableSettings);
  }, [stableSettings]);

  useLayoutEffect(() => {
    if (!lit) return;

    const motor = smoke.addMotor(group.current!, latest.current);

    trail.current = motor;

    return () => {
      motor.cut();
      trail.current = null;
    };
  }, [smoke, lit, target]);

  return <EffectGroup ref={group} target={target} {...groupProps} />;
};
