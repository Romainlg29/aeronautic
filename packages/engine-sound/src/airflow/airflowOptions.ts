import type { AirflowPart } from "@aeronautic/core";
import type { FlownNumber } from "../sources/FlownValue";
import type { SourcePlace } from "../sources/MountedSource";
import { FIGHTER_AIRFLOW } from "./fighterAirflow";

/** How much of the airframe is out in the wind, each 0 to 1. */
export type EngineSoundAirflowWork = {
  /** The landing gear, 1 being down. By default the flight's */
  gear: FlownNumber;

  /** The flaps, 1 being all the way down. By default the flight's */
  flaps: FlownNumber;

  /**
   * What else is out or open, by the name it was captured with, as
   * `{ "bay open": 1 }`. One not named is shut
   */
  open: Readonly<Record<string, FlownNumber>>;
};

/** The wind on an airframe: what it makes noise on, and how much is out. */
export type EngineSoundAirflowOptions = Partial<EngineSoundAirflowWork> & {
  /**
   * What the wind makes noise on: the `airflow` of `readFlightData` in
   * `@aeronautic/flight-model`, from a model captured ahead of time, or a list
   * of parts. By default a light fighter's, with no bay
   */
  shape?: readonly AirflowPart[] | null;

  /**
   * Whether the wing is as clean as a glider's, with no slat, flap track or gap
   * in it: its noise is then 8 dB fainter. No by default
   */
  isClean?: boolean;

  /**
   * Where it is heard from: a node, or a position in the aircraft's object's
   * frame. By default its origin
   */
  at?: SourcePlace;
};

/** The wind in place: how much is out, to change, and how to take it off. */
export type MountedWind = EngineSoundAirflowWork & { remove: () => void };

/** @internal */
export type ResolvedAirflow = {
  shape: readonly AirflowPart[];
  isClean: boolean;
  at: SourcePlace;
};

/** @internal */
export const defaultAirflowWork = (): EngineSoundAirflowWork => ({
  gear: ({ gear }) => gear,
  flaps: ({ flaps }) => flaps,
  open: {},
});

/** @internal */
export const resolveAirflow = ({
  shape,
  isClean = false,
  at = [0, 0, 0],
}: EngineSoundAirflowOptions): ResolvedAirflow => ({
  shape: shape ?? FIGHTER_AIRFLOW,
  isClean,
  at,
});
