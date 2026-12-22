import { devWarn } from "@aeronautic/core";
import { type Thrust, ThrustContext } from "@aeronautic/core/react";
import {
  type Ref,
  type ReactNode,
  type FC,
  useState,
  useLayoutEffect,
  useImperativeHandle,
  useMemo,
} from "react";
import {
  AirframeEngine as Core,
  type AirframeEngineOptions,
} from "../AirframeEngine";
import {
  AirframeEngineStoreProvider,
  useParentAirframe,
} from "./airframeStore";
import { useLive } from "./AirframeParts";

/**
 * Props for `<AirframeEngine>`.
 */
export type AirframeEngineProps = AirframeEngineOptions & {
  /** The engine, to read where it points */
  ref?: Ref<Core | null>;

  /**
   * Its afterburner, and anything else on its exhaust: an `<Afterburner>`
   * inside sits on the exhaust, turns with the nozzle and runs at the
   * engine's throttle
   */
  children?: ReactNode;
};

/**
 * One engine of the `<Airframe>` it sits in: its nozzle opening with the
 * throttle and turning with the stick and the pedals, its limits read off the
 * model.
 * @param props Which engine, and how
 * @returns Its children, on its thrust
 * @example
 * ```tsx
 * import { Airframe, AirframeEngine } from "@aeronautic/controls/react";
 * import type { Object3D } from "three";
 *
 * export const Jet = ({ model }: { model: Object3D }) => (
 *   <Airframe object={model}>
 *     <AirframeEngine side="left" />
 *     <AirframeEngine side="right" />
 *   </Airframe>
 * );
 * ```
 */
export const AirframeEngine: FC<AirframeEngineProps> = ({
  ref,
  children,
  ...props
}) => {
  const airframe = useParentAirframe("AirframeEngine");
  const live = useLive(props);
  const [engine, setEngine] = useState<Core | null>(null);

  const anchorKey =
    typeof props.anchor === "object" ? props.anchor : String(props.anchor);
  const key = JSON.stringify([props.side, props.vectoring]);

  useLayoutEffect(() => {
    const created = new Core(airframe, live);

    setEngine(created);

    if (!created.anchor) {
      devWarn(
        `engine:exhaust:${anchorKey}:${String(props.side)}`,
        "<AirframeEngine> found no exhaust to put its effects on. Mark the model's nozzle exit with an " +
          "FX_Exhaust node, or pass `anchor` with the node or its name.",
      );
    }

    return () => {
      setEngine(null);
      created.dispose();
    };
    // Which engine, and what its nozzle can do, by value
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [airframe, key, anchorKey]);

  useLayoutEffect(() => {
    engine?.refresh();
  });

  useImperativeHandle<Core | null, Core | null>(ref, () => engine, [engine]);

  const thrust = useMemo<Thrust | null>(
    () =>
      engine ? { anchor: engine.anchor, throttle: engine.throttle } : null,
    [engine],
  );

  // Its children read it, so they come once it is there
  if (engine === null) return null;

  return (
    <AirframeEngineStoreProvider instance={engine}>
      <ThrustContext value={thrust}>{children}</ThrustContext>
    </AirframeEngineStoreProvider>
  );
};
