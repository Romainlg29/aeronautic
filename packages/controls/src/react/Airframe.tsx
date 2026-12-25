import { devWarn, effectClock, type Flight } from "@aeronautic/core";
import { useEffectFlight, useFrameOrder } from "@aeronautic/core/react";
import { useFrame } from "@react-three/fiber";
import {
  type Ref,
  type ReactNode,
  type FC,
  useState,
  useRef,
  useLayoutEffect,
  useImperativeHandle,
} from "react";
import type { Object3D, AnimationClip } from "three";
import { Airframe as Core, type AirframeOptions } from "../Airframe";
import { AirframeDefaults } from "./AirframeDefaults";
import { AirframeStoreProvider } from "./airframeStore";

// The rig, for React
// See docs/design/controls.md

const DEFAULT_PARTS = <AirframeDefaults />;

/**
 * Props for `<Airframe>`.
 */
export type AirframeProps = Omit<
  AirframeOptions,
  "flight" | "animations" | "rates"
> & {
  /** The model, as a loaded glTF's scene */
  object: Object3D | null | undefined;

  /** The model's clips, for its parts to scrub */
  animations?: readonly AnimationClip[];

  /**
   * The flight its parts read. By default the nearest `<FlightProvider>`'s;
   * null moves only what is set by hand
   */
  flight?: Flight | null;

  /**
   * When the rig moves in the frame: the lowest first, and above 0 it takes
   * over rendering. The same on React Three Fiber 9 and 10
   */
  priority?: number;

  /** The rig, to move parts by hand or read where they are */
  ref?: Ref<Core | null>;

  /** The parts that move. Left out, every one: `<AirframeDefaults>` */
  children?: ReactNode;
};

/** What the rig is made from; the rest of its props are applied to it. */
type RigInput = Pick<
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

const warnIfEmpty = (rig: Core, object: Object3D) => {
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
const useRig = (input: RigInput): Core | null => {
  const { object, animations, names, filter, flight } = input;
  const [rig, setRig] = useState<Core | null>(null);
  const latestRef = useRef(input);

  latestRef.current = input;

  // By value, not by the arrays' identity
  const frameKey = JSON.stringify([input.forward, input.up]);

  useLayoutEffect(() => {
    if (!object) return;

    const { forward, up, settle, flight: first } = latestRef.current;
    const created = new Core(object, {
      animations,
      rig: input.rig,
      names,
      filter,
      forward,
      up,
      settle,
      flight: first,
    });

    setRig(created);
    warnIfEmpty(created, object);

    return () => {
      setRig(null);
      created.dispose();
    };
  }, [object, animations, input.rig, names, filter, frameKey]);

  useLayoutEffect(() => {
    if (rig) rig.flight = flight;
  }, [rig, flight]);

  return rig;
};

/**
 * A model's moving parts: the ones inside it, as `<AirframeElevons />` and
 * `<AirframeRudders />`, or every one when it is given no children. Its
 * children come once the model is there.
 * @param props The model, and how to rig it
 * @returns Its children
 * @example
 * ```tsx
 * import {
 *   Airframe,
 *   AirframeAilerons,
 *   AirframeGear,
 *   AirframeRudders,
 * } from "@aeronautic/controls/react";
 * import type { Object3D } from "three";
 *
 * export const Jet = ({ model }: { model: Object3D }) => (
 *   <Airframe object={model}>
 *     <AirframeAilerons />
 *     <AirframeRudders />
 *     <AirframeGear />
 *   </Airframe>
 * );
 * ```
 */
export const Airframe: FC<AirframeProps> = ({
  flight: givenFlight,
  priority = 0,
  ref,
  children = DEFAULT_PARTS,
  ...options
}) => {
  const flight = useEffectFlight(givenFlight);
  const rig = useRig({
    ...options,
    flight,
  });
  const order = useFrameOrder(priority);

  useImperativeHandle<Core | null, Core | null>(ref, () => rig, [rig]);
  useFrame((_unused, delta) => {
    rig?.update(delta * effectClock.timeScale);
  }, order);

  // Its parts read it, so they come once the model is rigged
  if (rig === null) return null;

  return (
    <AirframeStoreProvider instance={rig}>{children}</AirframeStoreProvider>
  );
};
