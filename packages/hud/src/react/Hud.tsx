import {
  EffectGroup,
  type EffectProps,
  splitSettings,
  useEffectFlight,
  useEffectScene,
  useFlownInstance,
  useInstance,
  useSettings,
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
import { Hud as Core } from "../Hud";
import { defaultHudSettings, type HudSettings } from "../hudOptions";
import { HudDefaults } from "./HudDefaults";
import { HudStoreProvider } from "./hudStore";

const SETTINGS = defaultHudSettings();
const DEFAULT_SYMBOLS = <HudDefaults />;

/**
 * What a `<Hud>`'s ref holds: the HUD itself.
 */
export type HudHandle = Core;

/** Props for `<Hud>`: every `<group>` prop, its settings, and these. */
export type HudProps = Omit<EffectProps, "children" | "pass"> &
  HudSettings & {
    /**
     * Draw in a volume pass, from `createVolumePass` or `createVolumeLayer`:
     * over an atmosphere's sky, give one with a `resolutionScale` of 1. By
     * default it is drawn in the scene, even inside `<Volumes>`, whose half
     * resolution is too coarse for its strokes
     */
    pass?: EffectProps["pass"];

    ref?: Ref<HudHandle>;

    /** What it shows. Left out, a fighter's: `<HudDefaults>` */
    children?: ReactNode;
  };

/**
 * A cockpit's head-up display, at the pilot's eye: put it in the aircraft
 * where the camera sits, inside a `<FlightProvider>`.
 * @param props Where the eye is, the light, the glass and the units
 * @returns The group
 * @example
 * ```tsx
 * import { FlightProvider } from "@aeronautic/core/react";
 * import { Hud } from "@aeronautic/hud/react";
 *
 * export const Cockpit = () => (
 *   <FlightProvider initialValues={{ airspeedMetersPerSecond: 220 }}>
 *     <Hud position={[0, 1, -3.74]} units="knots-feet" />
 *   </FlightProvider>
 * );
 * ```
 */
export const Hud: FC<HudProps> = ({
  target,
  forward,
  up,
  flight: givenFlight,
  pass: givenPass = null,
  ref,
  children = DEFAULT_SYMBOLS,
  ...rest
}) => {
  const [settings, groupProps] = splitSettings(SETTINGS, rest);
  const { pass, backdrop } = useEffectScene("<Hud>", givenPass);
  const flight = useEffectFlight(givenFlight);
  const group = useRef<Group>(null);

  const hud = useInstance(
    () => new Core({ ...settings, symbols: [], backdrop }),
    [backdrop],
  );

  useLayoutEffect(() => {
    if (!pass) return;

    pass.scene.add(hud.mesh);

    return () => void hud.mesh.removeFromParent();
  }, [pass, hud]);

  // A new target is a new group: hang the HUD on it
  useLayoutEffect(() => {
    group.current?.add(hud.group);

    return () => void hud.group.removeFromParent();
  }, [hud, target]);

  useSettings(hud, settings);
  useFlownInstance(hud, { forward, up }, flight);
  useImperativeHandle(ref, () => hud, [hud]);

  return (
    <EffectGroup ref={group} target={target} {...groupProps}>
      <HudStoreProvider instance={hud}>{children}</HudStoreProvider>
    </EffectGroup>
  );
};
