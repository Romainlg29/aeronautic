import {
  EffectGroup,
  splitSettings,
  useEffectFlight,
  useEffectScene,
  useFlownInstance,
  useInstance,
  useSettings,
  type EffectProps,
} from "@aeronautic/core/react";
import { useLayoutEffect, type FC, type ReactNode, type Ref } from "react";
import { Damage as Core } from "../trail/Damage";
import {
  defaultDamageSettings,
  type DamageOptions,
  type DamageSettings,
} from "../trail/damageOptions";
import { DamageDefaults } from "./DamagePoint";
import { DamageStoreProvider } from "./damageStore";
import { usePuffEffect } from "./usePuffEffect";

const SETTINGS = defaultDamageSettings();
const DEFAULT_PARTS = <DamageDefaults />;

/** What a `<Damage>`'s ref holds: the class itself. */
export type DamageHandle = Core;

/** Props for `<Damage>`: a `<group>`'s, its settings, and these. */
export type DamageProps = Omit<EffectProps, "children"> &
  DamageSettings &
  Pick<DamageOptions, "quality" | "capture"> & {
    /** The damage itself */
    ref?: Ref<DamageHandle>;

    /**
     * Where it is hit, as `<DamagePoint>`s. Left out, a burning engine:
     * `<DamageDefaults>`
     */
    children?: ReactNode;
  };

/**
 * Smoke and fire trailing from an aircraft, on the group it is, from the
 * `<DamagePoint>`s inside it.
 * @param props How the trails behave and look, and a `<group>`'s
 * @returns The group
 * @example
 * ```tsx
 * import { Damage, DamagePoint } from "@aeronautic/damage/react";
 *
 * export const HitWing = ({ health }: { health: number }) => (
 *   <Damage airspeedMetersPerSecond={180}>
 *     <DamagePoint
 *       position={[3, 0, 1]}
 *       smoke={1 - health}
 *       fire={health < 0.3 ? 1 : 0}
 *     />
 *   </Damage>
 * );
 * ```
 */
export const Damage: FC<DamageProps> = ({
  target,
  forward,
  up,
  quality = "high",
  capture = null,
  flight: givenFlight,
  pass: givenPass,
  ref,
  children = DEFAULT_PARTS,
  ...rest
}) => {
  const [settings, groupProps] = splitSettings(SETTINGS, rest);
  const { backdrop, pass } = useEffectScene("<Damage>", givenPass);
  const flight = useEffectFlight(givenFlight);
  const damage = useInstance(
    () => new Core({ ...settings, quality, backdrop }),
    [pass, backdrop],
  );
  const group = usePuffEffect(damage, { pass, quality, ref, target });

  useSettings(damage, settings);
  useFlownInstance(
    damage,
    {
      forward: forward ?? capture?.frame.forward,
      up: up ?? capture?.frame.up,
    },
    flight,
  );
  useLayoutEffect(() => damage.setCapture(capture), [damage, capture]);

  return (
    <EffectGroup ref={group} target={target} {...groupProps}>
      <DamageStoreProvider instance={damage}>{children}</DamageStoreProvider>
    </EffectGroup>
  );
};
