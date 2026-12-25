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
import { Rotor as Core } from "../Rotor";
import { defaultRotorSettings } from "../rotorOptions";
import { RotorDefaults } from "./RotorParts";
import type { RotorProps } from "./rotorProps";
import { RotorStoreProvider } from "./rotorStore";

const SETTINGS = defaultRotorSettings();
const DEFAULT_PARTS = <RotorDefaults />;

/** Nothing until a part is mounted: each turns its own on */
const NO_EFFECTS = { blades: false, tipVortices: false, outwash: false };

/**
 * One rotor, on the group it is, at the hub: its blades blurred, its tips'
 * vortices, and the dust, sand, snow or spray its downwash lifts.
 * @param props The rotor, what it lifts, the air and the ground
 * @returns The group
 * @example
 * ```tsx
 * import { Rotor } from "@aeronautic/rotor/react";
 *
 * // A UH-60's, ten metres over a dry field
 * export const Hovering = () => (
 *   <Rotor
 *     position={[0, 10, 0]}
 *     radiusMeters={8.18}
 *     blades={4}
 *     chordMeters={0.53}
 *     rotorSpeedRadiansPerSecond={27}
 *     massKilograms={8000}
 *     surface="dust"
 *   />
 * );
 * ```
 */
export const Rotor: FC<RotorProps> = ({
  target,
  forward,
  up,
  quality = "high",
  flight: givenFlight,
  pass: givenPass,
  ref,
  children = DEFAULT_PARTS,
  ...rest
}) => {
  const [settings, groupProps] = splitSettings(SETTINGS, rest);
  const { backdrop, pass } = useEffectScene("<Rotor>", givenPass);
  const flight = useEffectFlight(givenFlight);
  const group = useRef<Group>(null);
  const stableQuality = useStableValue(quality);

  const rotor = useInstance(
    () => new Core({ ...settings, effects: NO_EFFECTS, quality, backdrop }),
    [backdrop],
  );

  // The blades are lit with the scene; the dust and the vapor go in the pass
  useLayoutEffect(() => {
    if (!pass) return;

    const { cloud, vortices } = rotor;

    pass.scene.add(cloud, vortices);

    return () => void pass.scene.remove(cloud, vortices);
  }, [pass, rotor]);

  // A new target is a new group: hang the rotor on it
  useLayoutEffect(() => {
    group.current?.add(rotor.group);

    return () => void rotor.group.removeFromParent();
  }, [rotor, target]);

  useSettings(rotor, settings);
  useFlownInstance(rotor, { forward, up }, flight);
  useLayoutEffect(
    () => rotor.setQuality(stableQuality),
    [rotor, stableQuality],
  );
  useImperativeHandle(ref, () => rotor, [rotor]);

  return (
    <EffectGroup ref={group} target={target} {...groupProps}>
      <RotorStoreProvider instance={rotor}>{children}</RotorStoreProvider>
    </EffectGroup>
  );
};
