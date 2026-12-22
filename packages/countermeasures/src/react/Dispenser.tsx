import { useAddedPart } from "@aeronautic/core/react";
import type { ThreeElements } from "@react-three/fiber";
import { useRef, type FC } from "react";
import type { Group } from "three";
import type { Dispenser as DispenserMount } from "../types";
import { CountermeasuresContext } from "./Countermeasures";

/** Props for `<Dispenser>`: a `<group>`'s, and which way it throws. */
export type DispenserProps = Omit<ThreeElements["group"], "ref"> &
  Pick<DispenserMount, "direction">;

/**
 * One dispenser of the `<Countermeasures>` it sits in: its flares and chaff
 * leave where the group is.
 * @param props Where it is, and which way it throws them: down by default
 * @returns The group
 * @example
 * ```tsx
 * import { Countermeasures, Dispenser } from "@aeronautic/countermeasures/react";
 *
 * export const TailDispenser = ({ presses }: { presses: number }) => (
 *   <Countermeasures fire={presses}>
 *     <Dispenser position={[0, 0, 6]} direction={[0, -1, 0.5]} />
 *   </Countermeasures>
 * );
 * ```
 */
export const Dispenser: FC<DispenserProps> = ({ direction, ...groupProps }) => {
  const group = useRef<Group>(null);

  useAddedPart(
    CountermeasuresContext,
    ["Dispenser", "Countermeasures"],
    () => ({ at: group.current!, direction }),
    JSON.stringify(direction ?? null),
  );

  return <group ref={group} {...groupProps} />;
};
