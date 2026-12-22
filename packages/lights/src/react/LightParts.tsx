import {
  EffectGroup,
  type EffectPartProps,
  useStableValue,
} from "@aeronautic/core/react";
import { useLayoutEffect, useRef, type FC } from "react";
import type { Group } from "three";
import type { Lights } from "../Lights";
import type {
  AntiCollisionLightOptions,
  LandingLightOptions,
  LightMount,
  MountedLight,
  NavigationLightOptions,
} from "../types";
import { useParentLights } from "./lightsStore";

/** Props for `<NavigationLight>`: a `<group>`'s, and which light it is. */
export type NavigationLightProps = EffectPartProps &
  Omit<NavigationLightOptions, "at">;

/** Props for `<AntiCollisionLight>`: a `<group>`'s, and its flash. */
export type AntiCollisionLightProps = EffectPartProps &
  Omit<AntiCollisionLightOptions, "at">;

/** Props for `<LandingLight>`: a `<group>`'s, and its lamp. */
export type LandingLightProps = EffectPartProps &
  Omit<LandingLightOptions, "at">;

/**
 * Put a light on the `<Lights>` round it. Switching it is cheap; anything else
 * that changes takes it off and puts it on again.
 * @param part The component
 * @param options The light, but where it is
 * @param add Puts it on. Declare it outside the component
 * @returns The group it is on
 */
const useMountedLight = <Options extends { on?: boolean }>(
  part: string,
  { on = true, target, ...options }: Options & Pick<EffectPartProps, "target">,
  add: (
    lights: Lights,
    options: Omit<Options, "on" | "target"> & { at: LightMount },
  ) => MountedLight,
) => {
  const lights = useParentLights(part);
  const group = useRef<Group>(null);
  const mounted = useRef<MountedLight | null>(null);
  const stable = useStableValue(options);

  useLayoutEffect(() => {
    const light = add(lights, { ...stable, at: group.current! });

    mounted.current = light;

    return () => light.remove();
  }, [lights, stable, add, target]);

  useLayoutEffect(() => {
    if (mounted.current) mounted.current.on = on;
  }, [on, lights, stable, target]);

  return group;
};

const addNavigation = (lights: Lights, light: NavigationLightOptions) =>
  lights.addNavigationLight(light);

const addAntiCollision = (lights: Lights, light: AntiCollisionLightOptions) =>
  lights.addAntiCollisionLight(light);

const addLanding = (lights: Lights, light: LandingLightOptions) =>
  lights.addLandingLight(light);

/**
 * A position light of the `<Lights>` it sits in: red on the left wingtip,
 * green on the right, white astern.
 * @param props Which one, and where
 * @returns The group it is on
 * @example
 * ```tsx
 * import { Lights, NavigationLight } from "@aeronautic/lights/react";
 *
 * export const Wingtips = () => (
 *   <Lights>
 *     <NavigationLight side="left" position={[-7, 0, 1]} />
 *     <NavigationLight side="right" position={[7, 0, 1]} />
 *   </Lights>
 * );
 * ```
 */
export const NavigationLight: FC<NavigationLightProps> = ({
  target,
  side,
  on,
  illuminates,
  intensityScale,
  spill,
  chromaticity,
  ...groupProps
}) => {
  const group = useMountedLight(
    "NavigationLight",
    { target, side, on, illuminates, intensityScale, spill, chromaticity },
    addNavigation,
  );

  return <EffectGroup ref={group} target={target} {...groupProps} />;
};

/**
 * An anti-collision light of the `<Lights>` it sits in: a red beacon or a
 * white strobe.
 * @param props Where, its colour, and when in the cycle it flashes
 * @returns The group it is on
 * @example
 * ```tsx
 * import { AntiCollisionLight, Lights } from "@aeronautic/lights/react";
 *
 * export const Beacons = () => (
 *   <Lights>
 *     <AntiCollisionLight position={[0, 2, 3]} />
 *     <AntiCollisionLight
 *       color="white"
 *       phaseSeconds={0.5}
 *       position={[0, -1, 2]}
 *     />
 *   </Lights>
 * );
 * ```
 */
export const AntiCollisionLight: FC<AntiCollisionLightProps> = ({
  target,
  color,
  chromaticity,
  phaseSeconds,
  effectiveCandelas,
  flashesPerMinute,
  pulse,
  on,
  illuminates,
  ...groupProps
}) => {
  const group = useMountedLight(
    "AntiCollisionLight",
    {
      target,
      color,
      chromaticity,
      phaseSeconds,
      effectiveCandelas,
      flashesPerMinute,
      pulse,
      on,
      illuminates,
    },
    addAntiCollision,
  );

  return <EffectGroup ref={group} target={target} {...groupProps} />;
};

/**
 * A landing or taxi light of the `<Lights>` it sits in. It shines along the
 * group's -Z: turn the group to aim it, or give it a `direction`.
 * @param props Where, its lamp and what it is on
 * @returns The group it is on
 * @example
 * ```tsx
 * import { LandingLight, Lights } from "@aeronautic/lights/react";
 *
 * export const NoseGear = () => (
 *   <Lights>
 *     <LandingLight position={[0, -1, -4]} rotation={[-0.05, 0, 0]} onGear />
 *     <LandingLight lamp="taxi" position={[0, -1.2, -4]} onGear />
 *   </Lights>
 * );
 * ```
 */
export const LandingLight: FC<LandingLightProps> = ({
  target,
  lamp,
  direction,
  onGear,
  on,
  illuminates,
  ...groupProps
}) => {
  const group = useMountedLight(
    "LandingLight",
    { target, lamp, direction, onGear, on, illuminates },
    addLanding,
  );

  return <EffectGroup ref={group} target={target} {...groupProps} />;
};
