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
import { Lights as Core } from "../Lights";
import { defaultLightsSettings } from "../lightsOptions";
import type { LightsProps } from "./lightsProps";
import { LightsStoreProvider } from "./lightsStore";

const SETTINGS = defaultLightsSettings();

/**
 * One aircraft's lights, on the group it is: the `<NavigationLight>`s,
 * `<AntiCollisionLight>`s and `<LandingLight>`s inside it.
 * @param props The air, the eye and the gear
 * @returns The group
 * @example
 * ```tsx
 * import {
 *   AntiCollisionLight,
 *   LandingLight,
 *   Lights,
 *   NavigationLight,
 * } from "@aeronautic/lights/react";
 *
 * export const Aircraft = ({ isLanding }: { isLanding: boolean }) => (
 *   <Lights visibilityMeters={8000}>
 *     <NavigationLight side="left" position={[-7, 0, 1]} />
 *     <NavigationLight side="right" position={[7, 0, 1]} />
 *     <NavigationLight side="aft" position={[0, 1, 8]} />
 *     <AntiCollisionLight position={[0, 2, 3]} />
 *     <LandingLight position={[0, -1, -4]} onGear on={isLanding} />
 *   </Lights>
 * );
 * ```
 */
export const Lights: FC<LightsProps> = ({
  target,
  forward,
  up,
  quality = "high",
  flight: givenFlight,
  pass: givenPass,
  ref,
  children,
  ...rest
}) => {
  const [settings, groupProps] = splitSettings(SETTINGS, rest);
  const { scene, backdrop } = useEffectScene("<Lights>", givenPass);
  const flight = useEffectFlight(givenFlight);
  const group = useRef<Group>(null);
  const stableQuality = useStableValue(quality);

  const lights = useInstance(
    () => new Core({ ...settings, quality, backdrop }),
    [scene, backdrop],
  );

  useLayoutEffect(() => {
    scene.add(lights.volumes);

    return () => void lights.volumes.removeFromParent();
  }, [scene, lights]);

  // A new target is a new group: hang the lights on it
  useLayoutEffect(() => {
    group.current?.add(lights.group);

    return () => void lights.group.removeFromParent();
  }, [lights, target]);

  useSettings(lights, settings);
  useFlownInstance(lights, { forward, up }, flight);

  useLayoutEffect(
    () => lights.setQuality(stableQuality),
    [lights, stableQuality],
  );

  useImperativeHandle(ref, () => lights, [lights]);

  return (
    <EffectGroup ref={group} target={target} {...groupProps}>
      <LightsStoreProvider instance={lights}>{children}</LightsStoreProvider>
    </EffectGroup>
  );
};
