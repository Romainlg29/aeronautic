import { devWarn } from "@aeronautic/core";
import {
  sharedContext,
  type Thrust,
  ThrustContext,
} from "@aeronautic/core/react";
import {
  useContext,
  type Ref,
  type ReactNode,
  type FC,
  useState,
  useLayoutEffect,
  useImperativeHandle,
  useMemo,
} from "react";
import { Engine, type EngineOptions } from "../Engine";
import { useAirframe } from "./Airframe";
import { useLive } from "./drives";

const EngineContext = sharedContext<Engine | null>("engine", null);

/**
 * The nearest `<Engine>`: its nozzle's parts and limits, where its exhaust
 * points, its anchor.
 * @returns The engine, once its rig is there
 * @example
 * ```tsx
 * import { useEngine } from "@aeronautic/controls/react";
 *
 * export const HasNozzle = () => {
 *   const engine = useEngine();
 *
 *   return <>{engine === null ? "no engine" : "engine"}</>;
 * };
 * ```
 */
export const useEngine = (): Engine | null => useContext(EngineContext);

/**
 * Props for `<Engine>`.
 */
export type EngineProps = EngineOptions & {
  /** The engine, to read where it points */
  ref?: Ref<Engine | null>;

  /**
   * Its afterburner, and anything else on its exhaust: an `<Afterburner>`
   * inside sits on the exhaust, turns with the nozzle and runs at the
   * engine's throttle
   */
  children?: ReactNode;
};

/**
 * One engine: its nozzle opening with the throttle and turning with the
 * stick and the pedals, its limits read off the model.
 * @param props Which engine, and how
 * @returns Its children, on its thrust
 * @example
 * ```tsx
 * import { Airframe, EngineControl } from "@aeronautic/controls/react";
 * import type { Object3D } from "three";
 *
 * export const Jet = ({ model }: { model: Object3D }) => (
 *   <Airframe object={model}>
 *     <EngineControl side="left" />
 *     <EngineControl side="right" />
 *   </Airframe>
 * );
 * ```
 */
export const EngineControl: FC<EngineProps> = ({ ref, children, ...props }) => {
  const rig = useAirframe();
  const live = useLive(props);
  const [engine, setEngine] = useState<Engine | null>(null);

  const anchorKey =
    typeof props.anchor === "object" ? props.anchor : String(props.anchor);
  const key = JSON.stringify([props.side, props.vectoring]);

  useLayoutEffect(() => {
    if (!rig) return;

    const created = new Engine(rig, live);

    setEngine(created);

    if (!created.anchor) {
      devWarn(
        `engine:exhaust:${anchorKey}:${String(props.side)}`,
        "<Engine> found no exhaust to put its effects on. Mark the model's nozzle exit with an " +
          "FX_Exhaust node, or pass `anchor` with the node or its name.",
      );
    }

    return () => {
      setEngine(null);
      created.dispose();
    };
    // Which engine, and what its nozzle can do, by value
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rig, key, anchorKey]);

  useLayoutEffect(() => {
    engine?.refresh();
  });

  useImperativeHandle<Engine | null, Engine | null>(ref, () => engine, [
    engine,
  ]);

  const thrust = useMemo<Thrust | null>(
    () =>
      engine ? { anchor: engine.anchor, throttle: engine.throttle } : null,
    [engine],
  );

  return (
    <EngineContext.Provider value={engine}>
      <ThrustContext.Provider value={thrust}>{children}</ThrustContext.Provider>
    </EngineContext.Provider>
  );
};
