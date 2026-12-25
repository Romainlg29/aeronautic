import {
  EffectGroup,
  type EffectPartProps,
  useStableValue,
} from "@aeronautic/core/react";
import { useLayoutEffect, useRef, type FC } from "react";
import type { Group } from "three";
import type { Muzzle } from "../gunfireOptions";
import { useParentGunfire } from "./gunfireStore";

const NOSE_RIGHT = [1.45, 0.4, -3.2] as const;

/** Props for `<GunfireMuzzle>`: a `<group>`'s, `target`, and its aim. */
export type GunfireMuzzleProps = EffectPartProps & Pick<Muzzle, "direction">;

/**
 * One muzzle of the `<Gunfire>` it sits in: its rounds leave where the group
 * is.
 * @param props Where it is, and which way it fires in its own frame: by
 *   default the way the aircraft points, however the group is turned
 * @returns The group
 * @example
 * ```tsx
 * import { Gunfire, GunfireMuzzle } from "@aeronautic/gunfire/react";
 *
 * export const WingGuns = () => (
 *   <Gunfire>
 *     <GunfireMuzzle position={[-2, 0, -1]} />
 *     <GunfireMuzzle position={[2, 0, -1]} />
 *   </Gunfire>
 * );
 * ```
 */
export const GunfireMuzzle: FC<GunfireMuzzleProps> = ({
  target,
  direction,
  ...groupProps
}) => {
  const gunfire = useParentGunfire("GunfireMuzzle");
  const group = useRef<Group>(null);
  const aim = useStableValue(direction);

  useLayoutEffect(
    () => gunfire.addMuzzle({ at: group.current!, direction: aim }),
    [gunfire, aim, target],
  );

  return <EffectGroup ref={group} target={target} {...groupProps} />;
};

/**
 * The muzzle a `<Gunfire>` has when it is given no children: one, on the
 * right of the nose. Put it beside a trigger of yours.
 * @returns A `<GunfireMuzzle>`
 * @example
 * ```tsx
 * import { Gunfire, GunfireDefaults } from "@aeronautic/gunfire/react";
 *
 * export const Fighter = () => (
 *   <Gunfire tracerEvery={3}>
 *     <GunfireDefaults />
 *   </Gunfire>
 * );
 * ```
 */
export const GunfireDefaults: FC = () => (
  <GunfireMuzzle position={NOSE_RIGHT} />
);
