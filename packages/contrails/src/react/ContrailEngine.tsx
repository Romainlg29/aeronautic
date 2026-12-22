import { EffectGroup, type EffectPartProps } from "@aeronautic/core/react";
import { useLayoutEffect, useRef, type FC } from "react";
import type { Group } from "three";
import { useParentContrails } from "./contrailsStore";

const LEFT = [-0.75, 0.05, 7] as const;
const RIGHT = [0.75, 0.05, 7] as const;

/** Props for `<ContrailEngine>`: a `<group>`'s, and the `target` it is on. */
export type ContrailEngineProps = EffectPartProps;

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
export const ContrailEngine: FC<ContrailEngineProps> = ({
  target,
  ...groupProps
}) => {
  const group = useRef<Group>(null);

  const contrails = useParentContrails("ContrailEngine");

  useLayoutEffect(
    () => contrails.addEngine(group.current!),
    [contrails, target],
  );

  return <EffectGroup ref={group} target={target} {...groupProps} />;
};

/**
 * The engines a `<Contrails>` has when it is given no children: a twin
 * fighter's two, side by side.
 * @returns Two `<ContrailEngine>`s
 * @example
 * ```tsx
 * import { Contrails, ContrailsDefaults } from "@aeronautic/contrails/react";
 *
 * export const Fighter = () => (
 *   <Contrails>
 *     <ContrailsDefaults />
 *   </Contrails>
 * );
 * ```
 */
export const ContrailsDefaults: FC = () => (
  <>
    <ContrailEngine position={LEFT} />
    <ContrailEngine position={RIGHT} />
  </>
);
