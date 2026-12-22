import { useAddedPart } from "@aeronautic/core/react";
import type { ThreeElements } from "@react-three/fiber";
import { useRef, type FC } from "react";
import type { Group } from "three";
import type {
  AntiCollisionLight as AntiCollisionMount,
  BeamLight,
  NavigationLight as NavigationMount,
} from "../types";
import { LightsContext } from "./Lights";

type PartProps = Omit<ThreeElements["group"], "ref">;

/** Props for `<NavigationLight>`: a `<group>`'s, and which light it is. */
export type NavigationLightProps = PartProps & Pick<NavigationMount, "side">;

/** Props for `<AntiCollisionLight>`: a `<group>`'s, and its flash. */
export type AntiCollisionLightProps = PartProps &
  Omit<AntiCollisionMount, "at">;

/** Props for `<LandingLight>`: a `<group>`'s, and its lamp. */
export type LandingLightProps = PartProps & Omit<BeamLight, "at">;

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
  side,
  ...groupProps
}) => {
  const group = useRef<Group>(null);

  useAddedPart(
    LightsContext,
    ["NavigationLight", "Lights"],
    () => ({ list: "navigation", light: { side, at: group.current! } }),
    side,
  );

  return <group ref={group} {...groupProps} />;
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
  color,
  phaseSeconds,
  ...groupProps
}) => {
  const group = useRef<Group>(null);

  useAddedPart(
    LightsContext,
    ["AntiCollisionLight", "Lights"],
    () => ({
      list: "anticollision",
      light: { color, phaseSeconds, at: group.current! },
    }),
    JSON.stringify([color, phaseSeconds]),
  );

  return <group ref={group} {...groupProps} />;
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
 *   <Lights switches={{ landing: true, taxi: true }}>
 *     <LandingLight position={[0, -1, -4]} rotation={[-0.05, 0, 0]} onGear />
 *     <LandingLight lamp="taxi" position={[0, -1.2, -4]} onGear />
 *   </Lights>
 * );
 * ```
 */
export const LandingLight: FC<LandingLightProps> = ({
  lamp,
  direction,
  switch: onSwitch,
  onGear,
  ...groupProps
}) => {
  const group = useRef<Group>(null);

  useAddedPart(
    LightsContext,
    ["LandingLight", "Lights"],
    () => ({
      list: "beams",
      light: {
        lamp,
        direction,
        switch: onSwitch,
        onGear,
        at: group.current!,
      },
    }),
    JSON.stringify([lamp, direction, onSwitch, onGear]),
  );

  return <group ref={group} {...groupProps} />;
};
