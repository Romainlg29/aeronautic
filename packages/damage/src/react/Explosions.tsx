import {
  EffectGroup,
  splitSettings,
  useEffectScene,
  useInstance,
  useSettings,
  type EffectProps,
} from "@aeronautic/core/react";
import type { FC, ReactNode, Ref } from "react";
import { Explosions as Core } from "../explosions/Explosions";
import {
  defaultExplosionsSettings,
  type ExplosionsOptions,
  type ExplosionsSettings,
} from "../explosions/explosionsOptions";
import { ExplosionsStoreProvider } from "./explosionsStore";
import { usePuffEffect } from "./usePuffEffect";

const SETTINGS = defaultExplosionsSettings();

/** What an `<Explosions>`'s ref holds: the class itself, to `explode()`. */
export type ExplosionsHandle = Core;

/** Props for `<Explosions>`: a `<group>`'s, its settings, and these. */
export type ExplosionsProps = Omit<
  EffectProps,
  "children" | "flight" | "forward" | "up"
> &
  ExplosionsSettings &
  Pick<ExplosionsOptions, "quality"> & {
    /** The explosions themselves, to `explode()` */
    ref?: Ref<ExplosionsHandle>;

    /** What sets them off, with `useExplosions` */
    children?: ReactNode;
  };

/**
 * Stylized explosions, in the frame of the group it is. Put one in the scene
 * and set them off with `useExplosions`, or the ref.
 * @param props How they go off and how they look, and a `<group>`'s
 * @returns The group
 * @example
 * ```tsx
 * import {
 *   Explosions,
 *   type ExplosionsHandle,
 * } from "@aeronautic/damage/react";
 * import { useRef } from "react";
 *
 * export const Range = () => {
 *   const explosions = useRef<ExplosionsHandle>(null);
 *
 *   return (
 *     <>
 *       <Explosions ref={explosions} radiusMeters={15} />
 *       <mesh onClick={() => explosions.current?.explode({ scale: 1.5 })}>
 *         <boxGeometry />
 *       </mesh>
 *     </>
 *   );
 * };
 * ```
 */
export const Explosions: FC<ExplosionsProps> = ({
  target,
  quality = "high",
  pass: givenPass,
  ref,
  children,
  ...rest
}) => {
  const [settings, groupProps] = splitSettings(SETTINGS, rest);
  const { backdrop, pass } = useEffectScene("<Explosions>", givenPass);
  const explosions = useInstance(
    () => new Core({ ...settings, quality, backdrop }),
    [pass, backdrop],
  );
  const group = usePuffEffect(explosions, { pass, quality, ref, target });

  useSettings(explosions, settings);

  return (
    <EffectGroup ref={group} target={target} {...groupProps}>
      <ExplosionsStoreProvider instance={explosions}>
        {children}
      </ExplosionsStoreProvider>
    </EffectGroup>
  );
};
