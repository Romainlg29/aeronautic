import {
  EffectGroup,
  splitSettings,
  useEffectFlight,
  useEffectScene,
  useFlownInstance,
  useInstance,
  useSettings,
  useStableValue,
} from "@aeronautic/core/react";
import { useImperativeHandle, useLayoutEffect, useRef, type FC } from "react";
import type { Group } from "three";
import { Gunfire as Core } from "../Gunfire";
import { defaultGunfireSettings } from "../gunfireSettings";
import { GunfireDefaults } from "./GunfireMuzzle";
import type { GunfireProps } from "./gunfireProps";
import { GunfireStoreProvider } from "./gunfireStore";

const SETTINGS = defaultGunfireSettings();
const DEFAULT_PARTS = <GunfireDefaults />;

/**
 * One aircraft's guns, on the group it is, firing from the
 * `<GunfireMuzzle>`s inside it. Fire them with `useGunfire`, or the ref.
 * @param props The rate, and what the tracers, the flash and the smoke look
 *   like
 * @returns The group
 * @example
 * ```tsx
 * import {
 *   Gunfire,
 *   GunfireMuzzle,
 *   type GunfireHandle,
 * } from "@aeronautic/gunfire/react";
 * import type { Ref } from "react";
 *
 * export const Armed = ({ ref }: { ref: Ref<GunfireHandle> }) => (
 *   <Gunfire ref={ref} airspeedMetersPerSecond={200}>
 *     <GunfireMuzzle position={[1.4, 0.4, -3]} />
 *   </Gunfire>
 * );
 * ```
 */
export const Gunfire: FC<GunfireProps> = ({
  quality = "high",
  children = DEFAULT_PARTS,
  ref,
  stopTracer = null,
  target,
  forward,
  up,
  flight: givenFlight,
  pass: givenPass,
  ...rest
}) => {
  const group = useRef<Group>(null);
  const [settings, groupProps] = splitSettings(SETTINGS, rest);
  const { backdrop, pass } = useEffectScene("<Gunfire>", givenPass);
  const stableQuality = useStableValue(quality);
  const gunfire = useInstance(
    () => new Core({ ...settings, muzzles: [], quality, backdrop }),
    [pass, backdrop],
  );

  useSettings(gunfire, settings);
  useFlownInstance(gunfire, { forward, up }, useEffectFlight(givenFlight));
  useImperativeHandle(ref, () => gunfire, [gunfire]);

  useLayoutEffect(() => {
    gunfire.stopTracer = stopTracer;
  }, [gunfire, stopTracer]);

  useLayoutEffect(
    () => gunfire.setQuality(stableQuality),
    [gunfire, stableQuality],
  );

  // A new target is a new group: hang the guns on it
  useLayoutEffect(() => {
    group.current?.add(gunfire.group);

    return () => void gunfire.group.removeFromParent();
  }, [gunfire, target]);

  // Drawn over the backdrop, in the pass. The point lights stay in the
  // aircraft, lighting the scene
  useLayoutEffect(() => {
    const { light, glare, smoke } = gunfire;

    pass?.scene.add(smoke, light, glare);

    return () => void pass?.scene.remove(smoke, light, glare);
  }, [gunfire, pass]);

  return (
    <EffectGroup ref={group} target={target} {...groupProps}>
      <GunfireStoreProvider instance={gunfire}>{children}</GunfireStoreProvider>
    </EffectGroup>
  );
};
