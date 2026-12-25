import {
  EffectGroup,
  splitSettings,
  useEffectFlight,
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
import { MissileSmoke as Core } from "../missile/MissileSmoke";
import {
  defaultMissileSmokeSettings,
  type MissileSmokeOptions,
  type MissileSmokeSettings,
} from "../missile/missileSmokeOptions";
import { MissileSmokeStoreProvider } from "./missileSmokeStore";

const SETTINGS = defaultMissileSmokeSettings();

/** What a `<MissileSmoke>`'s ref holds: the class, to light motors with. */
export type MissileSmokeHandle = Core;

/** Props for `<MissileSmoke>`: every `<group>` prop, its settings, and these. */
export type MissileSmokeProps = Omit<
  EffectProps,
  "children" | "forward" | "up"
> &
  MissileSmokeSettings &
  Pick<MissileSmokeOptions, "quality"> & {
    /** The class, to light motors with or read the state of */
    ref?: Ref<MissileSmokeHandle>;

    /**
     * The missiles, each with a `<MissileMotor>` in it. There is none by
     * default: with no missile there is no smoke
     */
    children?: ReactNode;
  };

/**
 * The air missiles leave their smoke in: put it round every missile, once, in
 * what stands still. A missile can unmount, and its smoke stays.
 * @param props The day and its light
 * @returns The group
 * @example
 * ```tsx
 * import { MissileMotor, MissileSmoke } from "@aeronautic/contrails/react";
 *
 * export const Missiles = ({ ids }: { ids: readonly string[] }) => (
 *   <MissileSmoke altitudeMeters={5_000}>
 *     {ids.map((id) => (
 *       <group key={id} name={id}>
 *         <MissileMotor position={[0, 0, 1.5]} propellant="aluminized" />
 *       </group>
 *     ))}
 *   </MissileSmoke>
 * );
 * ```
 */
export const MissileSmoke: FC<MissileSmokeProps> = ({
  target,
  quality = "high",
  flight: givenFlight,
  pass: givenPass,
  ref,
  children,
  ...rest
}) => {
  const [settings, groupProps] = splitSettings(SETTINGS, rest);
  const { scene, backdrop } = useEffectScene("<MissileSmoke>", givenPass);
  const flight = useEffectFlight(givenFlight);
  const group = useRef<Group>(null);
  const stableQuality = useStableValue(quality);

  const smoke = useInstance(
    () => new Core({ ...settings, quality, backdrop }),
    [scene, backdrop],
  );

  useLayoutEffect(() => {
    scene.add(smoke.mesh);

    return () => void smoke.mesh.removeFromParent();
  }, [scene, smoke]);

  useLayoutEffect(() => {
    smoke.object = group.current;
  }, [smoke, target]);

  useLayoutEffect(() => {
    smoke.flight = flight;
  }, [smoke, flight]);

  useSettings(smoke, settings);

  useLayoutEffect(
    () => smoke.setQuality(stableQuality),
    [smoke, stableQuality],
  );

  useImperativeHandle(ref, () => smoke, [smoke]);

  return (
    <EffectGroup ref={group} target={target} {...groupProps}>
      <MissileSmokeStoreProvider instance={smoke}>
        {children}
      </MissileSmokeStoreProvider>
    </EffectGroup>
  );
};
