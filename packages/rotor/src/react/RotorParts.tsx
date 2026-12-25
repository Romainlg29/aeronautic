import { useLayoutEffect, type FC } from "react";
import type { RotorEffects } from "../types";
import { useParentRotor } from "./rotorStore";

// What a rotor draws, one by one: each is drawn while it is mounted

const useEffectPart = (part: string, effect: keyof RotorEffects) => {
  const rotor = useParentRotor(part);

  useLayoutEffect(() => {
    rotor.setEffect(effect, true);

    return () => rotor.setEffect(effect, false);
  }, [rotor, effect]);
};

/**
 * The blades, as opaque as the camera's shutter saw them: still, streaked or
 * a disc. Hide the model's own while it is drawn.
 * @returns Nothing: its `<Rotor>` draws it
 * @example
 * ```tsx
 * import { Rotor, RotorBlades } from "@aeronautic/rotor/react";
 *
 * // A tail rotor, thrusting to the side: no ground for it to blow on
 * export const TailRotor = () => (
 *   <Rotor
 *     position={[0.4, 1, 10]}
 *     up={[1, 0, 0]}
 *     radiusMeters={1.68}
 *     chordMeters={0.25}
 *     rootMeters={0.3}
 *     rotorSpeedRadiansPerSecond={124}
 *     massKilograms={400}
 *   >
 *     <RotorBlades />
 *   </Rotor>
 * );
 * ```
 */
export const RotorBlades = (): null => {
  useEffectPart("RotorBlades", "blades");

  return null;
};

/**
 * The vortex behind each blade's tip, white where the air is moist enough to
 * condense in its core.
 * @returns Nothing: its `<Rotor>` draws it
 * @example
 * ```tsx
 * import { Rotor, RotorTipVortices } from "@aeronautic/rotor/react";
 *
 * export const DampMorning = () => (
 *   <Rotor relativeHumidity={0.95}>
 *     <RotorTipVortices />
 *   </Rotor>
 * );
 * ```
 */
export const RotorTipVortices = (): null => {
  useEffectPart("RotorTipVortices", "tipVortices");

  return null;
};

/**
 * What the downwash lifts off the ground: dust, sand, snow or sea spray, by
 * the `<Rotor>`'s `surface`.
 * @returns Nothing: its `<Rotor>` draws it
 * @example
 * ```tsx
 * import { Rotor, RotorOutwash } from "@aeronautic/rotor/react";
 *
 * export const OverTheSea = () => (
 *   <Rotor position={[0, 12, 0]} surface="water">
 *     <RotorOutwash />
 *   </Rotor>
 * );
 * ```
 */
export const RotorOutwash = (): null => {
  useEffectPart("RotorOutwash", "outwash");

  return null;
};

/**
 * What a `<Rotor>` draws when it is given no children: all of it. Put it
 * beside a component of yours.
 * @returns The three parts
 * @example
 * ```tsx
 * import { Rotor, RotorDefaults } from "@aeronautic/rotor/react";
 *
 * export const Hovering = () => (
 *   <Rotor position={[0, 10, 0]}>
 *     <RotorDefaults />
 *   </Rotor>
 * );
 * ```
 */
export const RotorDefaults: FC = () => (
  <>
    <RotorBlades />
    <RotorTipVortices />
    <RotorOutwash />
  </>
);
