import { useFrame } from "@react-three/fiber";
import { useRef, useCallback, useSyncExternalStore } from "react";
import { type FlightValues, Flight } from "../Flight";
import { useFlightStore } from "./FlightProvider";
import { useInstance } from "./useInstance";
import { useFrameOrder } from "./frameOrder";

/**
 * Read the flight every frame, without rendering: for anything that moves
 * with it, a camera's shake or a sound's pitch.
 * @param callback Given the flight's values and the frame's length
 * @param priority When it runs: the lowest first, 0 by default, and above 0
 * it takes over rendering. The same on React Three Fiber 9 and 10
 * @example
 * ```tsx
 * import { useFlightFrame } from "@aeronautic/core/react";
 * import { useRef } from "react";
 * import type { Group } from "three";
 *
 * export const Needle = () => {
 *   const needle = useRef<Group>(null);
 *
 *   useFlightFrame((flight) => {
 *     needle.current?.rotation.set(0, 0, -flight.mach);
 *   });
 *
 *   return <group ref={needle} />;
 * };
 * ```
 */
export const useFlightFrame = (
  callback: (values: Readonly<FlightValues>, deltaSeconds: number) => void,
  priority = 0,
) => {
  const store = useFlightStore();
  const held = useRef(callback);
  const order = useFrameOrder(priority);

  held.current = callback;

  useFrame((_unused, delta) => {
    if (store) {
      held.current(store.values, delta);
    }
  }, order);
};

/**
 * How `useFlight` renders.
 */
export type UseFlightOptions<Value> = {
  /**
   * At most this many renders a second; the last change in a gap is never
   * dropped. Left out, it renders on every change of what is selected:
   * for a value that moves every frame, give it one
   */
  hz?: number;

  /** Whether two selections are the same, so no render. `Object.is` by default */
  equal?: (first: Value, second: Value) => boolean;
};

/** Hear the writes at most so often, the last in a gap never dropped */
const subscribeAtMost = (
  flight: Flight,
  hertz: number,
  onChange: () => void,
): (() => void) => {
  const gapMilliseconds = 1000 / hertz;
  let last = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const fire = () => {
    timer = undefined;
    last = performance.now();
    onChange();
  };

  const stop = flight.subscribe(() => {
    if (timer !== undefined) return;

    const wait = last + gapMilliseconds - performance.now();

    if (wait <= 0) fire();
    else timer = setTimeout(fire, wait);
  });

  return () => {
    stop();
    clearTimeout(timer);
  };
};

/**
 * Select from the flight for the UI: renders when the selection changes, at
 * most `hz` times a second.
 *
 * Select a number or a string, or give an `equal` for an object: a selector
 * that builds a new object every time renders on every write.
 * @param selector What to read, from the flight's values
 * @param options How often to render, and what counts as a change
 * @returns The selection, or the selector's on the default flight outside a
 *   provider
 * @example
 * ```tsx
 * import { useFlight } from "@aeronautic/core/react";
 *
 * export const MachMeter = () => {
 *   const mach = useFlight((flight) => flight.mach.toFixed(2), { hz: 10 });
 *
 *   return <span>Mach {mach}</span>;
 * };
 * ```
 */
export const useFlight = <Value>(
  selector: (values: Readonly<FlightValues>) => Value,
  options: UseFlightOptions<Value> = {},
): Value => {
  const store = useFlightStore();
  const fallback = useInstance(() => new Flight(), []);
  const flight = store ?? fallback;

  const { hz, equal = Object.is } = options;

  // The selector and the comparison change every render when written
  // inline; the last selection is kept so an equal one is the same value
  const latest = useRef({ selector, equal });

  latest.current = { selector, equal };

  // What was selected, at which write, by which selector
  const selected = useRef<{
    version: number;
    selector: unknown;
    value: Value;
  } | null>(null);

  const subscribe = useCallback(
    (onChange: () => void) =>
      hz !== undefined && hz > 0
        ? subscribeAtMost(flight, hz, onChange)
        : flight.subscribe(onChange),
    [flight, hz],
  );

  const snapshot = () => {
    const held = selected.current;
    const { selector: select, equal: same } = latest.current;

    if (held && held.version === flight.version && held.selector === select) {
      return held.value;
    }

    const value = select(flight.values);

    if (held && same(held.value, value)) {
      held.version = flight.version;
      held.selector = select;

      return held.value;
    }

    selected.current = { version: flight.version, selector: select, value };

    return value;
  };

  return useSyncExternalStore(subscribe, snapshot, snapshot);
};
