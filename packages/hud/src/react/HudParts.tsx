import type { FC } from "react";
import { hudAirspeed } from "../symbols/airspeed";
import { hudAltitude } from "../symbols/altitude";
import {
  hudAngleOfAttack,
  type HudAngleOfAttackOptions,
} from "../symbols/angleOfAttack";
import { hudBank, type HudBankOptions } from "../symbols/bank";
import { hudBoresight, type HudBoresightOptions } from "../symbols/boresight";
import {
  hudFlightPathMarker,
  type HudFlightPathMarkerOptions,
} from "../symbols/flightPathMarker";
import { hudHeading, type HudHeadingOptions } from "../symbols/heading";
import {
  hudPitchLadder,
  type HudPitchLadderOptions,
} from "../symbols/pitchLadder";
import type { HudTapeLook } from "../symbols/tape";
import { useSymbol } from "./useSymbol";

// The default symbols, one by one: each is written while it is mounted

/**
 * The mark where the nose points.
 * @param props Its shape and size, and its style
 * @returns Nothing: its `<Hud>` draws it
 * @example
 * ```tsx
 * import { Hud, HudBoresight } from "@aeronautic/hud/react";
 *
 * export const Bare = () => (
 *   <Hud>
 *     <HudBoresight shape="waterline" />
 *   </Hud>
 * );
 * ```
 */
export const HudBoresight: FC<HudBoresightOptions> = (props) => {
  useSymbol("HudBoresight", hudBoresight, props);

  return null;
};

/**
 * The horizon and the angles above and below it, lying on the world.
 * @param props How far apart its rungs are, their shape, and its style
 * @returns Nothing: its `<Hud>` draws it
 * @example
 * ```tsx
 * import { degreesToRadians } from "@aeronautic/core";
 * import { Hud, HudPitchLadder } from "@aeronautic/hud/react";
 *
 * export const Attitude = () => (
 *   <Hud>
 *     <HudPitchLadder stepRadians={degreesToRadians(10)} />
 *   </Hud>
 * );
 * ```
 */
export const HudPitchLadder: FC<HudPitchLadderOptions> = (props) => {
  useSymbol("HudPitchLadder", hudPitchLadder, props);

  return null;
};

/**
 * The small aircraft where the aircraft is going.
 * @param props Its shape, and its style
 * @returns Nothing: its `<Hud>` draws it
 * @example
 * ```tsx
 * import { Hud, HudFlightPathMarker, HudPitchLadder } from "@aeronautic/hud/react";
 *
 * export const Attitude = () => (
 *   <Hud>
 *     <HudPitchLadder />
 *     <HudFlightPathMarker />
 *   </Hud>
 * );
 * ```
 */
export const HudFlightPathMarker: FC<HudFlightPathMarkerOptions> = (props) => {
  useSymbol("HudFlightPathMarker", hudFlightPathMarker, props);

  return null;
};

/**
 * The airspeed's scale, in the `<Hud>`'s units.
 * @param props Where it is, how it is divided, and its style
 * @returns Nothing: its `<Hud>` draws it
 * @example
 * ```tsx
 * import { Hud, HudAirspeed } from "@aeronautic/hud/react";
 *
 * export const Speed = () => (
 *   <Hud airspeedReference="true" units="metric">
 *     <HudAirspeed />
 *   </Hud>
 * );
 * ```
 */
export const HudAirspeed: FC<HudTapeLook> = (props) => {
  useSymbol("HudAirspeed", hudAirspeed, props);

  return null;
};

/**
 * The altitude's scale, in the `<Hud>`'s units.
 * @param props Where it is, how it is divided, and its style
 * @returns Nothing: its `<Hud>` draws it
 * @example
 * ```tsx
 * import { Hud, HudAltitude } from "@aeronautic/hud/react";
 *
 * export const Height = () => (
 *   <Hud units="metric">
 *     <HudAltitude position={[0.11, 0]} />
 *   </Hud>
 * );
 * ```
 */
export const HudAltitude: FC<HudTapeLook> = (props) => {
  useSymbol("HudAltitude", hudAltitude, props);

  return null;
};

/**
 * The heading's scale.
 * @param props Where it is, how it is divided, and its style
 * @returns Nothing: its `<Hud>` draws it
 * @example
 * ```tsx
 * import { Hud, HudHeading } from "@aeronautic/hud/react";
 *
 * export const Compass = () => (
 *   <Hud>
 *     <HudHeading position={[0, -0.15]} />
 *   </Hud>
 * );
 * ```
 */
export const HudHeading: FC<HudHeadingOptions> = (props) => {
  useSymbol("HudHeading", hudHeading, props);

  return null;
};

/**
 * The bank's arc, its pointer towards the ground.
 * @param props Its arc, its ticks, where its middle is, and its style
 * @returns Nothing: its `<Hud>` draws it
 * @example
 * ```tsx
 * import { Hud, HudBank } from "@aeronautic/hud/react";
 *
 * export const Turning = () => (
 *   <Hud>
 *     <HudBank />
 *   </Hud>
 * );
 * ```
 */
export const HudBank: FC<HudBankOptions> = (props) => {
  useSymbol("HudBank", hudBank, props);

  return null;
};

/**
 * The approach's bracket beside the flight path marker.
 * @param props The angles it spans, when it shows, and its style
 * @returns Nothing: its `<Hud>` draws it
 * @example
 * ```tsx
 * import { Hud, HudAngleOfAttack, HudFlightPathMarker } from "@aeronautic/hud/react";
 *
 * export const Approach = () => (
 *   <Hud>
 *     <HudFlightPathMarker />
 *     <HudAngleOfAttack onGear={false} />
 *   </Hud>
 * );
 * ```
 */
export const HudAngleOfAttack: FC<HudAngleOfAttackOptions> = (props) => {
  useSymbol("HudAngleOfAttack", hudAngleOfAttack, props);

  return null;
};
