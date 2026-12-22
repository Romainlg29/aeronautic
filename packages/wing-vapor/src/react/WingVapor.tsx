import { devWarn } from "@aeronautic/core";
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
import {
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  type FC,
  type ReactNode,
} from "react";
import type { Group } from "three";
import { WingVapor as Core } from "../WingVapor";
import { defaultVaporAirframe, type VaporEffects } from "../types";
import {
  defaultWingVaporSettings,
  type WingVaporSettings,
} from "../wingVaporOptions";
import { WingVaporDefaults } from "./WingVaporParts";
import type { WingVaporProps } from "./wingVaporProps";
import { WingVaporStoreProvider } from "./wingVaporStore";

const SETTINGS = defaultWingVaporSettings();
const AIRFRAME = defaultVaporAirframe();

/** The parts turn them on */
const NOTHING_DRAWN: VaporEffects = {
  tipVortices: false,
  leadingEdgeVortices: false,
  wingSheet: false,
  cone: false,
  selfShadow: false,
};

const warnWithoutShape = (settings: WingVaporSettings, children: ReactNode) => {
  if (children !== undefined) return;
  if (Object.keys(settings).some((key) => key in AIRFRAME)) return;

  devWarn(
    "vapor:airframe",
    "<WingVapor> has no shape of its own, so it flies the default delta fighter's wing. " +
      "Put <WingVaporCapture object={model} /> and <WingVaporDefaults /> inside it to measure yours.",
  );
};

/**
 * One aircraft's wing vapour, following the group it is. It draws the
 * phenomena inside it, or every one when it is given no children.
 * @param props The aircraft, its flight and its day
 * @returns The group
 * @example
 * ```tsx
 * import {
 *   WingVapor,
 *   WingVaporCapture,
 *   WingVaporDefaults,
 * } from "@aeronautic/wing-vapor/react";
 * import type { Object3D } from "three";
 *
 * export const Vapor = ({ model }: { model: Object3D }) => (
 *   <WingVapor relativeHumidity={0.9} angleOfAttackRadians={0.2}>
 *     <WingVaporCapture object={model} />
 *     <WingVaporDefaults />
 *   </WingVapor>
 * );
 * ```
 */
export const WingVapor: FC<WingVaporProps> = ({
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
  const { scene, backdrop } = useEffectScene("<WingVapor>", givenPass);
  const flight = useEffectFlight(givenFlight);
  const group = useRef<Group>(null);
  const stableQuality = useStableValue(quality);

  warnWithoutShape(settings, children);

  const vapor = useInstance(
    () => new Core({ ...settings, ...NOTHING_DRAWN, quality, backdrop }),
    [scene, backdrop],
  );

  useLayoutEffect(() => {
    scene.add(vapor.mesh);

    return () => void vapor.mesh.removeFromParent();
  }, [scene, vapor]);

  // A new target is a new group: follow it
  useLayoutEffect(() => {
    vapor.object = group.current;
  }, [vapor, target]);

  useSettings(vapor, settings);
  useFlownInstance(vapor, { forward, up }, flight);

  useLayoutEffect(
    () => vapor.setQuality(stableQuality),
    [vapor, stableQuality],
  );

  useImperativeHandle(ref, () => vapor, [vapor]);

  return (
    <EffectGroup ref={group} target={target} {...groupProps}>
      <WingVaporStoreProvider instance={vapor}>
        {children === undefined ? <WingVaporDefaults /> : children}
      </WingVaporStoreProvider>
    </EffectGroup>
  );
};
