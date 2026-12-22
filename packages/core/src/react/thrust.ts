import { useContext } from "react";
import type { Object3D } from "three";
import type { FlightValues } from "../Flight";
import { sharedContext } from "./sharedContext";

/**
 * What an engine gives the effects inside it: where its exhaust leaves, and
 * its own throttle. `@aeronautic/controls`' `<Engine>` provides it, and an
 * `<Afterburner>` inside one sits on that exhaust and runs at that throttle.
 */
export type Thrust = {
  /** Where the exhaust leaves, moving with the nozzle. null until it's found */
  readonly anchor: Object3D | null;

  /** The engine's throttle, 0 to 1.1, read from the flight's values */
  readonly throttle: (values: Readonly<FlightValues>) => number;
};

/**
 * The nearest engine's thrust, for an effect that sits on it. Provide one
 * with `<ThrustContext value={…}>` for an engine of your own.
 */
export const ThrustContext = sharedContext<Thrust | null>("thrust", null);

/**
 * The nearest engine's thrust.
 * @returns It, or null outside an engine
 * @example
 * ```tsx
 * import { useThrust } from "@aeronautic/core/react";
 *
 * export const ThrustReadout = () => {
 *   const thrust = useThrust();
 *
 *   return <span>{thrust === null ? "no engine" : "engine"}</span>;
 * };
 * ```
 */
export const useThrust = (): Thrust | null => useContext(ThrustContext);
