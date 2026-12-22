import {
  EffectGroup,
  type EffectPartProps,
  useStableValue,
} from "@aeronautic/core/react";
import { useLayoutEffect, useRef, type FC } from "react";
import type { Group } from "three";
import type { Dispenser } from "../types";
import { useParentCountermeasures } from "./countermeasuresStore";

const LEFT = [-1, -0.57, 5] as const;
const RIGHT = [1, -0.57, 5] as const;

/**
 * Props for `<CountermeasuresDispenser>`: a `<group>`'s, the `target` it
 * is on, and which way it throws.
 */
export type CountermeasuresDispenserProps = EffectPartProps &
  Pick<Dispenser, "direction">;

/**
 * One dispenser of the `<Countermeasures>` it sits in: its flares and chaff
 * leave where the group is.
 * @param props Where it is, and which way it throws them: down by default
 * @returns The group
 * @example
 * ```tsx
 * import {
 *   Countermeasures,
 *   CountermeasuresDispenser,
 * } from "@aeronautic/countermeasures/react";
 *
 * export const TailDispenser = () => (
 *   <Countermeasures>
 *     <CountermeasuresDispenser position={[0, 0, 6]} direction={[0, -1, 0.5]} />
 *   </Countermeasures>
 * );
 * ```
 */
export const CountermeasuresDispenser: FC<CountermeasuresDispenserProps> = ({
  target,
  direction,
  ...groupProps
}) => {
  const countermeasures = useParentCountermeasures("CountermeasuresDispenser");
  const group = useRef<Group>(null);
  const stableDirection = useStableValue(direction);

  useLayoutEffect(
    () =>
      countermeasures.addDispenser({
        at: group.current!,
        direction: stableDirection,
      }),
    [countermeasures, stableDirection, target],
  );

  return <EffectGroup ref={group} target={target} {...groupProps} />;
};

/**
 * The dispensers a `<Countermeasures>` has when it is given no children: a
 * fighter's two, under the tail. Put them beside a button of yours.
 * @returns Two `<CountermeasuresDispenser>`s
 * @example
 * ```tsx
 * import {
 *   Countermeasures,
 *   CountermeasuresDefaults,
 * } from "@aeronautic/countermeasures/react";
 *
 * export const Fighter = () => (
 *   <Countermeasures flare="mju7">
 *     <CountermeasuresDefaults />
 *   </Countermeasures>
 * );
 * ```
 */
export const CountermeasuresDefaults: FC = () => (
  <>
    <CountermeasuresDispenser position={LEFT} />
    <CountermeasuresDispenser position={RIGHT} />
  </>
);
