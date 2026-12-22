import {
  EffectGroup,
  sharedContext,
  useAppliedProp,
  useEffectScene,
  useFlightSource,
  useFlownInstance,
  useInstance,
  usePartList,
  type AddPart,
} from "@aeronautic/core/react";

import {
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
  type FC,
} from "react";
import type { Group } from "three";
import { Lights as Core } from "../Lights";
import type { LightsAirframe } from "../lightsOptions";

import type { LightsProps } from "./lightsProps";

/**
 * A light added as a child: which list of the airframe it goes in, and it.
 * @internal
 */
export type LightPart = {
  [List in keyof LightsAirframe]: {
    list: List;
    light: LightsAirframe[List][number];
  };
}[keyof LightsAirframe];

/**
 * How a light adds itself to its `<Lights>`.
 * @internal
 */
export const LightsContext = sharedContext<AddPart<LightPart> | null>(
  "lights",
  null,
);

const mountedAirframe = (
  airframe: Partial<LightsAirframe> | undefined,
  parts: readonly LightPart[],
): Partial<LightsAirframe> | undefined => {
  if (parts.length === 0) return airframe;

  // A list no part is in is the airframe's, or empty
  const lights = <List extends keyof LightsAirframe>(list: List) => {
    const mounted = parts
      .filter((part) => part.list === list)
      .map((part) => part.light);

    return (mounted.length > 0
      ? mounted
      : (airframe?.[list] ?? [])) as unknown as LightsAirframe[List];
  };

  return {
    navigation: lights("navigation"),
    anticollision: lights("anticollision"),
    beams: lights("beams"),
  };
};

type Given<Name extends keyof LightsProps> = NonNullable<LightsProps[Name]>;

const apply = {
  airframe: (lights: Core, value: Given<"airframe">) =>
    lights.updateAirframe(value),
  switches: (lights: Core, value: Given<"switches">) =>
    lights.updateSwitches(value),
  navigation: (lights: Core, value: Given<"navigation">) =>
    lights.updateNavigation(value),
  anticollision: (lights: Core, value: Given<"anticollision">) =>
    lights.updateAntiCollision(value),
  air: (lights: Core, value: Given<"air">) => lights.updateAir(value),
  look: (lights: Core, value: Given<"look">) => lights.updateLook(value),
  illuminate: (lights: Core, value: Given<"illuminate">) =>
    lights.updateIlluminate(value),
  quality: (lights: Core, value: Given<"quality">) => lights.setQuality(value),
};

/**
 * One aircraft's lights, on the group it is. They are its `airframe`'s, or the
 * `<NavigationLight>`s, `<AntiCollisionLight>`s and `<LandingLight>`s inside
 * it.
 * @param props Where they are, which are on, the air and the eye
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
 * export const Aircraft = () => (
 *   <Lights switches={{ landing: true }}>
 *     <NavigationLight side="left" position={[-7, 0, 1]} />
 *     <NavigationLight side="right" position={[7, 0, 1]} />
 *     <NavigationLight side="aft" position={[0, 1, 8]} />
 *     <AntiCollisionLight position={[0, 2, 3]} />
 *     <LandingLight position={[0, -1, -4]} onGear />
 *   </Lights>
 * );
 * ```
 */
export const Lights: FC<LightsProps> = ({
  airframe,
  switches,
  navigation,
  anticollision,
  air,
  look,
  illuminate,
  gear,
  target,
  forward,
  up,
  quality = "high",
  source,
  pass: givenPass,
  ref,
  children,
  ...groupProps
}) => {
  const { scene, backdrop } = useEffectScene("<Lights>", givenPass);
  const flown = useFlightSource(source);
  const group = useRef<Group>(null);
  const [parts, addLight] = usePartList<LightPart>();
  const shape = useMemo(
    () => mountedAirframe(airframe, parts),
    [airframe, parts],
  );

  const lights = useInstance(
    () => new Core({ airframe, switches, gear, quality, backdrop }),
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

  useAppliedProp(lights, shape, apply.airframe);
  useAppliedProp(lights, switches, apply.switches);
  useAppliedProp(lights, navigation, apply.navigation);
  useAppliedProp(lights, anticollision, apply.anticollision);
  useAppliedProp(lights, air, apply.air);
  useAppliedProp(lights, look, apply.look);
  useAppliedProp(lights, illuminate, apply.illuminate);
  useAppliedProp(lights, quality, apply.quality);
  useFlownInstance(lights, { forward, up }, flown);

  useLayoutEffect(() => {
    if (gear !== undefined) lights.setGear(gear);
  }, [lights, gear]);

  useImperativeHandle(ref, () => lights, [lights]);

  return (
    <EffectGroup ref={group} target={target} {...groupProps}>
      <LightsContext value={addLight}>{children}</LightsContext>
    </EffectGroup>
  );
};
