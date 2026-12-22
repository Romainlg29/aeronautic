import { type Flight, devWarn } from "@aeronautic/core";
import {
  sharedContext,
  useFlightStore,
  useFrameOrder,
} from "@aeronautic/core/react";
import { useFrame } from "@react-three/fiber";
import {
  useContext,
  type Ref,
  type ReactNode,
  type FC,
  useState,
  useRef,
  useLayoutEffect,
  useImperativeHandle,
} from "react";
import type { Object3D, AnimationClip } from "three";
import {
  ControlRig,
  type ControlRigOptions,
  type ControlRates,
} from "../ControlRig";

// The rig, for React
// See docs/design/controls.md

const AirframeContext = sharedContext<ControlRig | null>("airframe", null);

/**
 * The rig of the nearest `<Airframe>`, once its model is there.
 * @returns The rig, or null
 * @example
 * ```tsx
 * import { useAirframe } from "@aeronautic/controls/react";
 *
 * export const PartCount = () => {
 *   const rig = useAirframe();
 *
 *   return <>{rig?.surfaces.length ?? 0}</>;
 * };
 * ```
 */
export const useAirframe = (): ControlRig | null => useContext(AirframeContext);

/**
 * Props for `<Airframe>`.
 */
export type AirframeProps = Omit<
  ControlRigOptions,
  "source" | "animations" | "rates"
> & {
  /** The model, as a loaded glTF's scene */
  object: Object3D | null | undefined;

  /** The model's clips, for its parts to scrub */
  animations?: readonly AnimationClip[];

  /**
   * The flight its parts read. By default the nearest `<FlightProvider>`'s;
   * null moves only what is set by hand
   */
  source?: Flight | null;

  /** How fast each kind moves, over the defaults */
  rates?: Partial<ControlRates>;

  /**
   * When the rig moves in the frame: the lowest first, and above 0 it takes
   * over rendering. The same on React Three Fiber 9 and 10
   */
  priority?: number;

  /** The rig, to move parts by hand or read where they are */
  ref?: Ref<ControlRig | null>;

  /** The parts that move it, and anything else */
  children?: ReactNode;
};

/** What the rig is made from; the rest of its props are applied to it. */
type RigSource = Pick<
  AirframeProps,
  | "object"
  | "animations"
  | "rig"
  | "names"
  | "filter"
  | "forward"
  | "up"
  | "settle"
> & { flight: Flight | null };

const warnIfEmpty = (rig: ControlRig, object: Object3D) => {
  if (rig.surfaces.length > 0 || rig.clips.size > 0) return;

  devWarn(
    `airframe:empty:${object.uuid}`,
    `<Airframe> found no control surfaces in "${object.name || "its model"}". ` +
      "Name the moving nodes CTRL_Aileron_L, CTRL_Rudder and so on, or pass `names` to map yours.",
  );
};

/**
 * Make a rig for a model, and take it off again: in an effect, for it puts
 * pivots into the model.
 */
const useRig = (source: RigSource): ControlRig | null => {
  const { object, animations, names, filter, flight } = source;
  const [rig, setRig] = useState<ControlRig | null>(null);
  const latestRef = useRef(source);

  latestRef.current = source;

  // By value, not by the arrays' identity
  const frameKey = JSON.stringify([source.forward, source.up]);

  useLayoutEffect(() => {
    if (!object) return;

    const { forward, up, settle, flight: first } = latestRef.current;
    const created = new ControlRig(object, {
      animations,
      rig: source.rig,
      names,
      filter,
      forward,
      up,
      settle,
      source: first,
    });

    setRig(created);
    warnIfEmpty(created, object);

    return () => {
      setRig(null);
      created.dispose();
    };
  }, [object, animations, source.rig, names, filter, frameKey]);

  useLayoutEffect(() => {
    if (rig) rig.source = flight;
  }, [rig, flight]);

  return rig;
};

/** Keep how fast its parts move as asked, by value */
const useRates = (
  rig: ControlRig | null,
  rates: Partial<ControlRates> | undefined,
) => {
  const ratesKey = JSON.stringify(rates ?? {});

  useLayoutEffect(() => {
    if (!rig) return;

    Object.assign(rig.rates, JSON.parse(ratesKey));
    rig.refresh();
  }, [rig, ratesKey]);
};

/**
 * A model's moving parts. Moves nothing by itself: put the parts that should
 * move inside it, as `<Elevons />` and `<Rudders />`, or `<FighterControls />`
 * for all of them.
 * @param props The model, and how to rig it
 * @returns Its children
 * @example
 * ```tsx
 * import { Airframe, Ailerons, Rudders, Gear } from "@aeronautic/controls/react";
 * import type { Object3D } from "three";
 *
 * export const Jet = ({ model }: { model: Object3D }) => (
 *   <Airframe object={model}>
 *     <Ailerons />
 *     <Rudders />
 *     <Gear />
 *   </Airframe>
 * );
 * ```
 */
export const Airframe: FC<AirframeProps> = ({
  source,
  rates,
  priority = 0,
  ref,
  children,
  ...options
}) => {
  const provided = useFlightStore();
  const rig = useRig({
    ...options,
    flight: source === undefined ? provided : source,
  });
  const order = useFrameOrder(priority);

  useRates(rig, rates);
  useImperativeHandle<ControlRig | null, ControlRig | null>(ref, () => rig, [
    rig,
  ]);
  useFrame((_unused, delta) => {
    rig?.update(delta);
  }, order);

  return (
    <AirframeContext.Provider value={rig}>{children}</AirframeContext.Provider>
  );
};
