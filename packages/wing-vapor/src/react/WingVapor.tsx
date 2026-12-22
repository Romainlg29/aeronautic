import { devWarn } from "@aeronautic/core";
import {
  EffectGroup,
  sharedContext,
  useAppliedProp,
  useEffectScene,
  useFlightSource,
  useFlownInstance,
  useInstance,
  usePartList,
  useShallowStable,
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
import { WingVapor as Core } from "../WingVapor";
import type { VaporEffects } from "../types";
import { useCapture } from "./useCapture";
import type { WingVaporProps } from "./wingVaporProps";

/**
 * How a phenomenon adds itself to its `<WingVapor>`.
 * @internal
 */
export const WingVaporContext = sharedContext<AddPart<
  keyof VaporEffects
> | null>("wing-vapor", null);

const NO_EFFECTS: Partial<VaporEffects> = {};

const drawnEffects = (
  effects: Partial<VaporEffects>,
  parts: readonly (keyof VaporEffects)[],
): Partial<VaporEffects> =>
  parts.length === 0
    ? effects
    : {
        ...effects,
        tipVortices: parts.includes("tipVortices"),
        leadingEdgeVortices: parts.includes("leadingEdgeVortices"),
        wing: parts.includes("wing"),
        cone: parts.includes("cone"),
      };

const warnWithoutAirframe = ({
  airframe,
  capture,
  measured,
}: WingVaporProps) => {
  if (airframe !== undefined || capture || measured) return;

  devWarn(
    "vapor:airframe",
    "<WingVapor> has no airframe, capture or measured, so it flies the default delta fighter's wing. " +
      "Give it capture={model} to measure yours.",
  );
};

type Given<Name extends keyof WingVaporProps> = NonNullable<
  WingVaporProps[Name]
>;

const apply = {
  flight: (vapor: Core, value: Given<"flight">) => vapor.updateFlight(value),
  air: (vapor: Core, value: Given<"air">) => vapor.updateAir(value),
  look: (vapor: Core, value: Given<"look">) => vapor.updateLook(value),
  effects: (vapor: Core, value: Given<"effects">) => vapor.setEffects(value),
  quality: (vapor: Core, value: Given<"quality">) => vapor.setQuality(value),
};

/**
 * Give the vapour its aircraft: the measurement first, then the airframe over
 * it.
 * @param vapor The vapour
 * @param props The model, a measurement done ahead of time, and the airframe
 */
const useVaporAirframe = (vapor: Core, props: WingVaporProps) => {
  const captured = useCapture(vapor, props);
  const shape = props.measured ?? captured;
  const airframe = useShallowStable(props.airframe);

  useLayoutEffect(() => {
    if (shape) {
      vapor.applyCapture(shape);
    } else {
      vapor.setShape(null);
    }

    if (airframe) vapor.updateAirframe(airframe);
  }, [vapor, shape, airframe]);
};

/**
 * One aircraft's wing vapour, following the group it is. It draws every
 * phenomenon, or only the ones inside it: `<TipVortices>`,
 * `<LeadingEdgeVortices>`, `<WingSheet>` and `<VaporCone>`.
 * @param props The aircraft, its flight and its day
 * @returns The group
 * @example
 * ```tsx
 * import { VaporCone, WingVapor } from "@aeronautic/wing-vapor/react";
 * import type { Object3D } from "three";
 *
 * export const Transonic = ({ model }: { model: Object3D }) => (
 *   <WingVapor capture={model} air={{ relativeHumidity: 0.9 }}>
 *     <VaporCone />
 *   </WingVapor>
 * );
 * ```
 */
export const WingVapor: FC<WingVaporProps> = (props) => {
  const {
    airframe,
    flight,
    air,
    look,
    effects = NO_EFFECTS,
    target,
    forward,
    up,
    capture: _capture,
    captureFilter: _captureFilter,
    measured: _measured,
    quality = "high",
    onCaptured: _onCaptured,
    onCaptureError: _onCaptureError,
    source,
    pass: givenPass,
    ref,
    children,
    ...groupProps
  } = props;

  warnWithoutAirframe(props);

  const { scene, backdrop } = useEffectScene("<WingVapor>", givenPass);
  const flown = useFlightSource(source);
  const group = useRef<Group>(null);
  const [parts, addPart] = usePartList<keyof VaporEffects>();
  const drawn = useMemo(() => drawnEffects(effects, parts), [effects, parts]);

  const vapor = useInstance(
    () => new Core({ airframe, flight, air, look, effects, quality, backdrop }),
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

  useFlownInstance(vapor, { forward, up }, flown);
  useVaporAirframe(vapor, props);
  useAppliedProp(vapor, flight, apply.flight);
  useAppliedProp(vapor, air, apply.air);
  useAppliedProp(vapor, look, apply.look);
  useAppliedProp(vapor, drawn, apply.effects);
  useAppliedProp(vapor, quality, apply.quality);
  useImperativeHandle(ref, () => vapor, [vapor]);

  return (
    <EffectGroup ref={group} target={target} {...groupProps}>
      <WingVaporContext value={addPart}>{children}</WingVaporContext>
    </EffectGroup>
  );
};
