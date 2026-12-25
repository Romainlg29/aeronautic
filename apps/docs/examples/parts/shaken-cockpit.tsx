import { Airframe } from "@aeronautic/controls/react";
import { useFlightFrame } from "@aeronautic/core/react";
import { type FC, useRef } from "react";
import type { GridHelper } from "three";
import { useFlyingFighter } from "../shared/fighter";

const GRID_SQUARE_METERS = 250;
const HEIGHT_METERS = 300;

/** The ground going by under an aircraft that stays where it is. */
export const PassingGround: FC = () => {
  const grid = useRef<GridHelper>(null);

  useFlightFrame((flight, deltaSeconds) => {
    if (!grid.current) return;

    const { position } = grid.current;

    position.z =
      (position.z + flight.airspeedMetersPerSecond * deltaSeconds) %
      GRID_SQUARE_METERS;
  });

  return (
    <gridHelper
      ref={grid}
      args={[30_000, 30_000 / GRID_SQUARE_METERS, "#4f74a3", "#4f74a3"]}
      position={[0, -HEIGHT_METERS, 0]}
    />
  );
};

/** The fighter round its pilot, stick and all. */
export const Cockpit: FC = () => {
  const { scene, animations } = useFlyingFighter();

  return (
    <>
      <primitive object={scene} />
      <Airframe object={scene} animations={animations} />
    </>
  );
};
