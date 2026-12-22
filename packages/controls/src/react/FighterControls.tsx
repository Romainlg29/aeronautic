import { type ReactNode, type FC, useMemo } from "react";
import { engineSides } from "../Engine";
import type { FighterControlsOptions } from "../fighter";
import { useAirframe } from "./Airframe";
import { EngineControl } from "./EngineControl";
import {
  Ailerons,
  Elevators,
  Elevons,
  Stabilators,
  Canards,
  Rudders,
  Flaps,
  LeadingEdgeFlaps,
  Airbrakes,
  Spoilers,
  DragRudders,
  Gear,
  Cockpit,
} from "./drives";

/**
 * Props for `<FighterControls>`.
 */
export type FighterControlsProps = FighterControlsOptions & {
  /** Put inside each engine, as an `<Afterburner />` */
  exhaust?: ReactNode;
};

/**
 * Every part of a fighter, driven the way a fighter's are, and an engine for
 * each side with a nozzle.
 * @param props How
 * @returns The parts
 * @example
 * ```tsx
 * import { Airframe, FighterControls } from "@aeronautic/controls/react";
 * import type { Object3D } from "three";
 *
 * export const Jet = ({ model }: { model: Object3D }) => (
 *   <Airframe object={model}>
 *     <FighterControls pitchShare={0.8} />
 *   </Airframe>
 * );
 * ```
 */
export const FighterControls: FC<FighterControlsProps> = ({
  pitchShare,
  engine,
  exhaust,
}) => {
  const rig = useAirframe();
  const sides = useMemo(() => (rig ? engineSides(rig) : []), [rig]);

  return (
    <>
      <Ailerons />
      <Elevators />
      <Elevons pitchShare={pitchShare} />
      <Stabilators pitchShare={pitchShare} />
      <Canards />
      <Rudders />
      <Flaps />
      <LeadingEdgeFlaps />
      <Airbrakes />
      <Spoilers />
      <DragRudders />
      <Gear />
      <Cockpit />
      {sides.map((side) => (
        <EngineControl key={side ?? "centre"} {...engine} side={side}>
          {exhaust}
        </EngineControl>
      ))}
    </>
  );
};
