import {
  EffectGroup,
  splitSettings,
  useEffectScene,
  useInstance,
  useSettings,
  useStableValue,
  type EffectProps,
} from "@aeronautic/core/react";
import {
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  type FC,
  type ReactNode,
  type Ref,
} from "react";
import type { Group } from "three";
import { BulletImpacts as Core } from "../impacts/BulletImpacts";
import type { BulletImpactsOptions } from "../impacts/bulletImpactsOptions";
import {
  defaultBulletImpactsSettings,
  type BulletImpactsSettings,
} from "../impacts/bulletImpactsSettings";
import { BulletImpactsStoreProvider } from "./bulletImpactsStore";

const SETTINGS = defaultBulletImpactsSettings();

/** What a `<BulletImpacts>`'s ref holds: the class itself, to `hit()`. */
export type BulletImpactsHandle = Core;

/** Props for `<BulletImpacts>`: a `<group>`'s, its settings, and these. */
export type BulletImpactsProps = Omit<
  EffectProps,
  "children" | "flight" | "forward" | "up"
> &
  BulletImpactsSettings &
  Pick<BulletImpactsOptions, "quality"> & {
    /** The impacts themselves, to `hit()` */
    ref?: Ref<BulletImpactsHandle>;

    /** What makes the hits, with `useBulletImpacts` */
    children?: ReactNode;
  };

/**
 * What rounds knock out of what they hit: sparks from metal, dust from soil,
 * splashes from water. Put one in the scene, not in an aircraft, and say what
 * was hit with `useBulletImpacts`, or the ref.
 * @param props How the hits look, and a `<group>`'s
 * @returns The group
 * @example
 * ```tsx
 * import {
 *   BulletImpacts,
 *   type BulletImpactsHandle,
 * } from "@aeronautic/gunfire/react";
 * import { useRef } from "react";
 *
 * export const Range = () => {
 *   const impacts = useRef<BulletImpactsHandle>(null);
 *
 *   return (
 *     <>
 *       <BulletImpacts ref={impacts} dustHeightMeters={5} />
 *       <mesh
 *         onClick={({ point }) =>
 *           impacts.current?.hit({
 *             surface: "soil",
 *             position: point.toArray(),
 *           })
 *         }
 *       >
 *         <boxGeometry />
 *       </mesh>
 *     </>
 *   );
 * };
 * ```
 */
export const BulletImpacts: FC<BulletImpactsProps> = ({
  target,
  quality = "high",
  pass: givenPass,
  ref,
  children,
  ...rest
}) => {
  const group = useRef<Group>(null);
  const [settings, groupProps] = splitSettings(SETTINGS, rest);
  const { backdrop, pass } = useEffectScene("<BulletImpacts>", givenPass);
  const stableQuality = useStableValue(quality);
  const impacts = useInstance(
    () => new Core({ ...settings, quality, backdrop }),
    [pass, backdrop],
  );

  useSettings(impacts, settings);
  useImperativeHandle(ref, () => impacts, [impacts]);

  useLayoutEffect(
    () => impacts.setQuality(stableQuality),
    [impacts, stableQuality],
  );

  // A new target is a new group: hang the impacts on it
  useLayoutEffect(() => {
    group.current?.add(impacts.group);

    return () => void impacts.group.removeFromParent();
  }, [impacts, target]);

  // Drawn over the backdrop, in the pass
  useLayoutEffect(() => {
    if (!pass) return;

    const { dust, light, glare } = impacts;

    pass.scene.add(dust, light, glare);

    return () => void pass.scene.remove(dust, light, glare);
  }, [impacts, pass]);

  return (
    <EffectGroup ref={group} target={target} {...groupProps}>
      <BulletImpactsStoreProvider instance={impacts}>
        {children}
      </BulletImpactsStoreProvider>
    </EffectGroup>
  );
};
