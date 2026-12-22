import { useFrame } from "@react-three/fiber";
import { useRef, useCallback } from "react";
import type { FlightValues, Flight } from "../Flight";
import { useProvidedFlight } from "./FlightProvider";
import { useFrameOrder } from "./frameOrder";
import { useSelected } from "./useSelected";

const useFlightOf = (hook: string): Flight => {
  const flight = useProvidedFlight();

  if (flight === null) {
    throw new Error(`${hook}: call it inside <FlightProvider>.`);
  }

  return flight;
};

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
  const flight = useFlightOf("useFlightFrame");
  const held = useRef(callback);
  const order = useFrameOrder(priority);

  held.current = callback;

  useFrame((_unused, delta) => {
    held.current(flight.values, delta);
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
  maximumHertz?: number;

  /** Whether two selections are the same, so no render. By value by default */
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

type UseFlight = {
  (): Flight;
  <Value>(
    selector: (values: Readonly<FlightValues>) => Value,
    options?: UseFlightOptions<Value>,
  ): Value;
};

/**
 * The nearest `<FlightProvider>`'s flight: to write to, or with a selector to
 * show in the UI. It renders when the selection changes, at most
 * `maximumHertz` times a second.
 * @param selector What to read, from the flight's values
 * @param options How often to render, and what counts as a change
 * @returns The flight, or the selection
 * @example
 * ```tsx
 * import { useFlight } from "@aeronautic/core/react";
 *
 * export const Throttle = () => {
 *   const flight = useFlight();
 *   const mach = useFlight((values) => values.mach.toFixed(2), {
 *     maximumHertz: 10,
 *   });
 *
 *   return (
 *     <button onClick={() => flight.set({ throttle: 1.1 })}>Mach {mach}</button>
 *   );
 * };
 * ```
 */
export const useFlight = (<Value>(
  selector?: (values: Readonly<FlightValues>) => Value,
  { maximumHertz, equal }: UseFlightOptions<Value> = {},
): Flight | Value => {
  const flight = useFlightOf("useFlight");

  const subscribe = useCallback(
    (onChange: () => void) =>
      maximumHertz !== undefined && maximumHertz > 0
        ? subscribeAtMost(flight, maximumHertz, onChange)
        : flight.subscribe(onChange),
    [flight, maximumHertz],
  );

  return useSelected<Flight | Value>(
    subscribe,
    () => (selector === undefined ? flight : selector(flight.values)),
    equal as
      | ((first: Flight | Value, second: Flight | Value) => boolean)
      | undefined,
  );
}) as UseFlight;
