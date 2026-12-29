import {
  createEffectStore,
  type EffectStoreHook,
  type EffectStoreState,
} from "@aeronautic/core/react";
import type { Carried } from "../capture/additions";
import type { FlightModel, PilotInput } from "../FlightModel";
import type { Placed } from "../placed";

const createActions = (model: FlightModel) => ({
  /** Put it somewhere, at a speed and an attitude */
  place: (placed: Placed) => model.place(placed),

  /** Tell it what the pilot does. What is left out keeps its last value */
  input: (input: Partial<PilotInput>) => model.input(input),

  /** Say what it carries or has open, by the names it was captured with */
  carry: (carried: Carried) => model.carry(carried),
});

/** What `useFlightModel` selects from: its actions, and `instance`. */
export type FlightModelStoreState = EffectStoreState<
  FlightModel,
  ReturnType<typeof createActions>
>;

const store = createEffectStore({
  name: "flight-model",
  component: "FlightModel",
  hook: "useFlightModel",
  actions: createActions,
});

/** @internal */
export const FlightModelStoreProvider = store.Provider;

/**
 * The `<FlightModel>` this is in: the class itself, or what a selector picks
 * from its actions. What it flies like is in `useFlight`.
 * @returns The class, or the selection
 * @example
 * ```tsx
 * import { useFlightModel } from "@aeronautic/flight-model/react";
 * import { useEffect } from "react";
 *
 * export const RestartKey = () => {
 *   const place = useFlightModel((model) => model.place);
 *
 *   useEffect(() => {
 *     const restart = (event: KeyboardEvent) => {
 *       if (event.key === "r") place({ position: [0, 1000, 0] });
 *     };
 *
 *     window.addEventListener("keydown", restart);
 *
 *     return () => window.removeEventListener("keydown", restart);
 *   }, [place]);
 *
 *   return null;
 * };
 * ```
 */
export const useFlightModel: EffectStoreHook<
  FlightModel,
  FlightModelStoreState
> = store.useEffectStore;
