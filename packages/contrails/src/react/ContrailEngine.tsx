import { useAddedPart } from "@aeronautic/core/react";
import type { ThreeElements } from "@react-three/fiber";
import { useRef, type FC } from "react";
import type { Group } from "three";
import { ContrailsContext } from "./Contrails";

/** Props for `<ContrailEngine>`: a `<group>`'s, its `position` first. */
export type ContrailEngineProps = Omit<ThreeElements["group"], "ref">;

/**
 * One engine of the `<Contrails>` it sits in: its exhaust leaves where the
 * group is, read every frame, so it follows whatever it is inside.
 * @param props Where it is
 * @returns The group
 * @example
 * ```tsx
 * import { ContrailEngine, Contrails } from "@aeronautic/contrails/react";
 *
 * export const SingleEngined = () => (
 *   <Contrails>
 *     <ContrailEngine position={[0, 0.2, 4]} />
 *   </Contrails>
 * );
 * ```
 */
export const ContrailEngine: FC<ContrailEngineProps> = (props) => {
  const group = useRef<Group>(null);

  useAddedPart(
    ContrailsContext,
    ["ContrailEngine", "Contrails"],
    () => group.current!,
    "",
  );

  return <group ref={group} {...props} />;
};
