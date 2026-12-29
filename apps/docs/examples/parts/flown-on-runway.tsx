import { useFrameOrder, useInstance } from "@aeronautic/core/react";
import type { Aircraft, PilotInput, Placed } from "@aeronautic/flight-model";
import {
  FlightModel,
  type FlightModelHandle,
} from "@aeronautic/flight-model/react";
import { useFrame } from "@react-three/fiber";
import type { FC, ReactNode, RefObject } from "react";
import { Object3D } from "three";
import { useOrbit } from "../shared/orbit";
import { Chase } from "./chase";
import { Runway } from "./runway";

/** What an aircraft flown from the runway is given by what draws it. */
export type FlownProps = {
  /** What the pilot does, read each step */
  pilot: RefObject<Partial<PilotInput>>;
  model: RefObject<FlightModelHandle | null>;
};

/**
 * An aircraft flown from a runway, the camera along with it. It starts again
 * once it has hit the ground without its wheels under it.
 */
export const FlownOnRunway: FC<
  FlownProps & {
    aircraft: Aircraft;

    /** Where it starts, read once: give a `key` to start elsewhere */
    start: Placed;

    /** Its origin lower than this over the runway, it is not on its wheels */
    crashedMeters: number;
    isWet?: boolean;
    createWorker?: () => Worker;
    children: ReactNode;
  }
> = ({
  pilot,
  model,
  aircraft,
  start,
  crashedMeters,
  isWet = false,
  createWorker,
  children,
}) => {
  const body = useInstance(() => new Object3D(), []);
  const chase = useInstance(() => new Chase(), []);
  const orbit = useOrbit();

  // After the aircraft has flown, before what is drawn round it
  const order = useFrameOrder(-1);

  useFrame(({ camera }) => {
    if (!model.current) return;

    model.current.pose(body);
    if (body.position.y < crashedMeters) model.current.place(start);

    chase.follow(body.position, camera, orbit);
  }, order);

  return (
    <>
      <Runway isWet={isWet} />
      <FlightModel
        ref={model}
        aircraft={aircraft}
        groundY={0}
        groundFriction={isWet ? 0.35 : 0.7}
        initialPlacement={start}
        input={() => pilot.current}
        createWorker={createWorker}
      >
        {children}
      </FlightModel>
    </>
  );
};
