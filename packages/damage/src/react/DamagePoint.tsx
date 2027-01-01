import { EffectGroup, type EffectPartProps } from "@aeronautic/core/react";
import { useLayoutEffect, useRef, type FC } from "react";
import type { Group } from "three";
import type {
  DamageLevel,
  DamagePoint as PointOptions,
  DamagePointHandle,
} from "../trail/damageOptions";
import { useParentDamage } from "./damageStore";

const ENGINE = [0, 0.2, 5] as const;

/**
 * Props for `<DamagePoint>`: a `<group>`'s, the `target` it is on, and how
 * badly it is hit.
 */
export type DamagePointProps = EffectPartProps &
  DamageLevel &
  Pick<PointOptions, "onSkin">;

/**
 * One place the aircraft of the `<Damage>` it sits in is hit. Its smoke and
 * fire leave where the group is; taken out, the smoke it left fades.
 * @param props Where it is, and how badly it is hit
 * @returns The group
 * @example
 * ```tsx
 * import { Damage, DamagePoint } from "@aeronautic/damage/react";
 *
 * export const LeftEngineOut = () => (
 *   <Damage>
 *     <DamagePoint position={[-0.7, 0, 5]} smoke={1} fire={0.8} />
 *   </Damage>
 * );
 * ```
 */
export const DamagePoint: FC<DamagePointProps> = ({
  target,
  smoke,
  fire,
  radiusMeters,
  onSkin = true,
  ...groupProps
}) => {
  const damage = useParentDamage("DamagePoint");
  const group = useRef<Group>(null);
  const handle = useRef<DamagePointHandle>(null);

  useLayoutEffect(() => {
    const added = damage.addPoint({ at: group.current!, onSkin });

    handle.current = added;

    return () => added.remove();
  }, [damage, target, onSkin]);

  // Apart from the adding, so a new level leaves the trail as it is
  useLayoutEffect(
    () => handle.current?.update({ smoke, fire, radiusMeters }),
    [damage, target, onSkin, smoke, fire, radiusMeters],
  );

  return <EffectGroup ref={group} target={target} {...groupProps} />;
};

/**
 * What a `<Damage>` has when it is given no children: an engine on fire, at
 * the tail.
 * @returns One `<DamagePoint>`
 * @example
 * ```tsx
 * import { Damage, DamageDefaults } from "@aeronautic/damage/react";
 *
 * export const Burning = () => (
 *   <Damage smokeSeconds={10}>
 *     <DamageDefaults />
 *   </Damage>
 * );
 * ```
 */
export const DamageDefaults: FC = () => (
  <DamagePoint position={ENGINE} fire={1} onSkin={false} />
);
