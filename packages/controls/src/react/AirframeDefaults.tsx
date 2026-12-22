import { type ReactNode, type FC, useMemo } from "react";
import { engineSides } from "../AirframeEngine";
import type { FighterControlsOptions } from "../fighter";
import { AirframeEngine } from "./AirframeEngine";
import {
  AirframeAilerons,
  AirframeElevators,
  AirframeElevons,
  AirframeStabilators,
  AirframeCanards,
  AirframeRudders,
  AirframeFlaps,
  AirframeLeadingEdgeFlaps,
  AirframeAirbrakes,
  AirframeSpoilers,
  AirframeDragRudders,
  AirframeGear,
  AirframeCockpit,
} from "./AirframeParts";
import { useParentAirframe } from "./airframeStore";

/**
 * Props for `<AirframeDefaults>`: how its tail and its engines are driven.
 */
export type AirframeDefaultsProps = FighterControlsOptions & {
  /** Put on each engine's exhaust, as an `<Afterburner />` */
  children?: ReactNode;
};

/**
 * What an `<Airframe>` moves when it is given no children: every part its
 * model has, the way a fighter's are, and an engine for each side with a
 * nozzle. A part of your own beside it wins over its.
 * @param props How, and what is on each exhaust
 * @returns The parts
 * @example
 * ```tsx
 * import { Airframe, AirframeDefaults } from "@aeronautic/controls/react";
 * import type { Object3D } from "three";
 *
 * export const Jet = ({ model }: { model: Object3D }) => (
 *   <Airframe object={model}>
 *     <AirframeDefaults pitchShare={0.8} vectoring={false} />
 *   </Airframe>
 * );
 * ```
 */
export const AirframeDefaults: FC<AirframeDefaultsProps> = ({
  pitchShare,
  children,
  ...engine
}) => {
  const airframe = useParentAirframe("AirframeDefaults");
  const sides = useMemo(() => engineSides(airframe), [airframe]);

  return (
    <>
      <AirframeAilerons />
      <AirframeElevators />
      <AirframeElevons pitchShare={pitchShare} />
      <AirframeStabilators pitchShare={pitchShare} />
      <AirframeCanards />
      <AirframeRudders />
      <AirframeFlaps />
      <AirframeLeadingEdgeFlaps />
      <AirframeAirbrakes />
      <AirframeSpoilers />
      <AirframeDragRudders />
      <AirframeGear />
      <AirframeCockpit />
      {sides.map((side) => (
        <AirframeEngine key={side ?? "centre"} {...engine} side={side}>
          {children}
        </AirframeEngine>
      ))}
    </>
  );
};
