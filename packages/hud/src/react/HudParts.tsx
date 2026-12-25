import { useStableValue } from "@aeronautic/core/react";
import { useLayoutEffect, useRef, type FC } from "react";
import { hudAirspeed } from "../symbols/airspeed";
import { hudAltitude } from "../symbols/altitude";
import {
  hudAngleOfAttack,
  type HudAngleOfAttackOptions,
} from "../symbols/angleOfAttack";
import { hudBank } from "../symbols/bank";
import { hudBoresight } from "../symbols/boresight";
import { hudFlightPathMarker } from "../symbols/flightPathMarker";
import { hudHeading } from "../symbols/heading";
import {
  hudPitchLadder,
  type HudPitchLadderOptions,
} from "../symbols/pitchLadder";
import { hudReadout, type HudReadoutOptions } from "../symbols/readout";
import type {
  HudPlacement,
  HudSymbol as CoreSymbol,
} from "../symbols/symbolTypes";
import { useParentHud } from "./hudStore";

// The symbols, one by one: each is written while it is mounted

const asSymbol = (symbol: CoreSymbol) => symbol;

/**
 * Put a symbol on the `<Hud>` round it, and make it again when its options
 * change.
 * @param part The component
 * @param create Makes it. Declare it outside the component
 * @param options What it is made from
 */
const useSymbol = <Options extends object>(
  part: string,
  create: (options: Options) => CoreSymbol,
  options: Options,
) => {
  const hud = useParentHud(part);
  const stable = useStableValue(options);

  useLayoutEffect(() => {
    const mounted = hud.addSymbol(create(stable));

    return () => mounted.remove();
  }, [hud, create, stable]);
};

/**
 * The cross where the nose points.
 * @returns Nothing: its `<Hud>` draws it
 * @example
 * ```tsx
 * import { Hud, HudBoresight } from "@aeronautic/hud/react";
 *
 * export const Bare = () => (
 *   <Hud>
 *     <HudBoresight />
 *   </Hud>
 * );
 * ```
 */
export const HudBoresight: FC = () => {
  useSymbol("HudBoresight", hudBoresight, {});

  return null;
};

/**
 * The horizon and the angles above and below it, lying on the world.
 * @param props How far apart its rungs are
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
export const HudFlightPathMarker: FC = () => {
  useSymbol("HudFlightPathMarker", hudFlightPathMarker, {});

  return null;
};

/**
 * The airspeed's scale, in the `<Hud>`'s units.
 * @param props Where it is, from the middle of the field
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
export const HudAirspeed: FC<HudPlacement> = (props) => {
  useSymbol("HudAirspeed", hudAirspeed, props);

  return null;
};

/**
 * The altitude's scale, in the `<Hud>`'s units.
 * @param props Where it is, from the middle of the field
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
export const HudAltitude: FC<HudPlacement> = (props) => {
  useSymbol("HudAltitude", hudAltitude, props);

  return null;
};

/**
 * The heading's scale.
 * @param props Where it is, from the middle of the field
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
export const HudHeading: FC<HudPlacement> = (props) => {
  useSymbol("HudHeading", hudHeading, props);

  return null;
};

/**
 * The bank's arc, its pointer towards the ground.
 * @param props The middle of the arc, from the middle of the field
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
export const HudBank: FC<HudPlacement> = (props) => {
  useSymbol("HudBank", hudBank, props);

  return null;
};

/**
 * The approach's bracket beside the flight path marker.
 * @param props The angles it spans, and whether it waits for the gear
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

/**
 * A number of your own.
 * @param props What it reads, its label, and where it is
 * @returns Nothing: its `<Hud>` draws it
 * @example
 * ```tsx
 * import { Hud, HudDefaults, HudReadout } from "@aeronautic/hud/react";
 *
 * export const WithThrottle = () => (
 *   <Hud>
 *     <HudDefaults />
 *     <HudReadout
 *       label="THR"
 *       value={({ flight }) => flight.throttle * 100}
 *       position={[0.125, -0.112]}
 *     />
 *   </Hud>
 * );
 * ```
 */
export const HudReadout: FC<HudReadoutOptions> = ({ value, ...options }) => {
  const latest = useRef(value);

  // Read in the frame, so writing it inline is fine
  latest.current = value;

  const held = useRef<HudReadoutOptions["value"]>((situation) =>
    latest.current(situation),
  );

  useSymbol("HudReadout", hudReadout, { ...options, value: held.current });

  return null;
};

/**
 * A symbol of your own, written with the pen every frame.
 * @param props What draws it
 * @returns Nothing: its `<Hud>` draws it
 * @example
 * ```tsx
 * import type { HudPen, HudSituation } from "@aeronautic/hud";
 * import { Hud, HudDefaults, HudSymbol } from "@aeronautic/hud/react";
 * import { Vector2, Vector3 } from "three";
 *
 * const RUNWAY = new Vector3(0, 0, -8000);
 * const at = new Vector2();
 *
 * // A box round the runway, wherever it is seen
 * const drawRunway = (pen: HudPen, situation: HudSituation) => {
 *   if (situation.project(RUNWAY, at)) pen.circle(at.x, at.y, 0.012);
 * };
 *
 * export const Approach = () => (
 *   <Hud>
 *     <HudDefaults />
 *     <HudSymbol draw={drawRunway} />
 *   </Hud>
 * );
 * ```
 */
export const HudSymbol: FC<CoreSymbol> = ({ draw }) => {
  const latest = useRef(draw);

  latest.current = draw;

  const held = useRef<CoreSymbol["draw"]>((pen, situation) =>
    latest.current(pen, situation),
  );

  useSymbol("HudSymbol", asSymbol, { draw: held.current });

  return null;
};
