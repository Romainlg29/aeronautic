import {
  EffectGroup,
  splitSettings,
  useEffectFlight,
  useEffectScene,
  useInstance,
  useSettings,
  useStableValue,
} from "@aeronautic/core/react";
import { useImperativeHandle, useLayoutEffect, useRef, type FC } from "react";
import type { Group } from "three";
import { Tires as Core } from "../Tires";
import { defaultTiresSettings } from "../tiresOptions";
import { TiresDefaults } from "./Tire";
import type { TiresProps } from "./tiresProps";
import { TiresStoreProvider } from "./tiresStore";

const SETTINGS = defaultTiresSettings();
const DEFAULT_PARTS = <TiresDefaults />;

/**
 * One aircraft's tires, from the `<Tire>`s inside it: they smoke as they touch
 * down, and throw up the water of a wet runway.
 * @param props The runway, the air and the light
 * @returns The group
 * @example
 * ```tsx
 * import { Tire, Tires } from "@aeronautic/tires/react";
 * import type { Object3D } from "three";
 *
 * export const Gear = ({ left, right }: Record<string, Object3D>) => (
 *   <Tires waterDepthMeters={0.003}>
 *     <Tire target={left} />
 *     <Tire target={right} />
 *   </Tires>
 * );
 * ```
 */
export const Tires: FC<TiresProps> = ({
  target,
  quality = "high",
  flight: givenFlight,
  pass: givenPass,
  ref,
  children = DEFAULT_PARTS,
  ...rest
}) => {
  const [settings, groupProps] = splitSettings(SETTINGS, rest);
  const { backdrop, pass } = useEffectScene("<Tires>", givenPass);
  const flight = useEffectFlight(givenFlight);
  const group = useRef<Group>(null);
  const stableQuality = useStableValue(quality);

  const tires = useInstance(
    () => new Core({ ...settings, tires: [], quality, backdrop }),
    [pass, backdrop],
  );

  // A new target is a new group: hang the tires on it, and what is drawn in the
  // pass if there is one
  useLayoutEffect(() => {
    group.current?.add(tires.group);
    (pass?.scene ?? tires.group).add(tires.mesh);

    return () => {
      tires.group.removeFromParent();
      tires.mesh.removeFromParent();
    };
  }, [tires, pass, target]);

  useSettings(tires, settings);

  useLayoutEffect(() => {
    tires.flight = flight;
  }, [tires, flight]);

  useLayoutEffect(
    () => tires.setQuality(stableQuality),
    [tires, stableQuality],
  );

  useImperativeHandle(ref, () => tires, [tires]);

  return (
    <EffectGroup ref={group} target={target} {...groupProps}>
      <TiresStoreProvider instance={tires}>{children}</TiresStoreProvider>
    </EffectGroup>
  );
};
