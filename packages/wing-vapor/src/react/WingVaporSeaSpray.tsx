import {
  splitSettings,
  useEffectScene,
  useInstance,
  useSettings,
  useStableValue,
  type EffectProps,
} from "@aeronautic/core/react";
import { useImperativeHandle, useLayoutEffect, type Ref } from "react";
import { SeaSpray } from "../spray/SeaSpray";
import {
  defaultSeaSpraySettings,
  type SeaSprayOptions,
  type SeaSpraySettings,
} from "../spray/seaSprayOptions";
import { useParentWingVapor } from "./wingVaporStore";

const SETTINGS = defaultSeaSpraySettings();

/** What a `<WingVaporSeaSpray>`'s ref holds: the class, to `clear()` it. */
export type WingVaporSeaSprayHandle = SeaSpray;

/** Props for `<WingVaporSeaSpray>`: the sea, and how finely it is drawn. */
export type WingVaporSeaSprayProps = SeaSpraySettings &
  Pick<SeaSprayOptions, "quality"> &
  Pick<EffectProps, "pass"> & {
    /** The spray itself */
    ref?: Ref<WingVaporSeaSprayHandle>;
  };

/**
 * The water the wing's wake tears off the sea in a low pass. The wing, its
 * lift and the light are its `<WingVapor>`'s; the spray stays over the water.
 * @param props The sea
 * @returns Nothing: it is drawn in the scene
 * @example
 * ```tsx
 * import {
 *   WingVapor,
 *   WingVaporDefaults,
 *   WingVaporSeaSpray,
 * } from "@aeronautic/wing-vapor/react";
 *
 * export const LowPass = () => (
 *   <WingVapor airspeedMetersPerSecond={220} angleOfAttackRadians={0.08}>
 *     <WingVaporDefaults />
 *     <WingVaporSeaSpray seaY={0} />
 *   </WingVapor>
 * );
 * ```
 */
export const WingVaporSeaSpray = ({
  quality = "high",
  pass: givenPass,
  ref,
  ...rest
}: WingVaporSeaSprayProps): null => {
  const vapor = useParentWingVapor("WingVaporSeaSpray");
  const [settings] = splitSettings(SETTINGS, rest);
  const { scene, backdrop } = useEffectScene("<WingVaporSeaSpray>", givenPass);
  const stableQuality = useStableValue(quality);
  const spray = useInstance(
    () => new SeaSpray({ ...settings, vapor, quality, backdrop }),
    [vapor, scene, backdrop],
  );

  useLayoutEffect(() => {
    scene.add(spray.mesh);

    return () => void spray.mesh.removeFromParent();
  }, [scene, spray]);

  useSettings(spray, settings);

  useLayoutEffect(
    () => spray.setQuality(stableQuality),
    [spray, stableQuality],
  );

  useImperativeHandle(ref, () => spray, [spray]);

  return null;
};
