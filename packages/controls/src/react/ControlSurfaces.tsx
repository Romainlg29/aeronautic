import type { FC } from "react";
import { type AirframeProps, Airframe } from "./Airframe";
import { type FighterControlsProps, FighterControls } from "./FighterControls";

/**
 * Props for `<ControlSurfaces>`.
 */
export type ControlSurfacesProps = AirframeProps & FighterControlsProps;

/**
 * A model's control surfaces, nozzles and gear, all moving with the flight
 * of the nearest `<FlightProvider>`: an `<Airframe>` with
 * `<FighterControls>`.
 * @param props The model, how to rig it and how to drive it
 * @returns The rig's parts
 * @example
 * ```tsx
 * import { ControlSurfaces, Clip } from "@aeronautic/controls/react";
 * import type { Object3D } from "three";
 *
 * export const Jet = ({ model }: { model: Object3D }) => (
 *   <ControlSurfaces object={model}>
 *     <Clip clip="Canopy" from={() => 0} />
 *   </ControlSurfaces>
 * );
 * ```
 */
export const ControlSurfaces: FC<ControlSurfacesProps> = ({
  pitchShare,
  engine,
  exhaust,
  children,
  ...airframe
}) => (
  <Airframe {...airframe}>
    <FighterControls
      pitchShare={pitchShare}
      engine={engine}
      exhaust={exhaust}
    />
    {children}
  </Airframe>
);
