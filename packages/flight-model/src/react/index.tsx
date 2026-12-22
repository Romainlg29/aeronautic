import type { Flight } from "@aeronautic/core";
import {
  useFlightStore,
  useFrameOrder,
  useInstance,
} from "@aeronautic/core/react";
import { useFrame, type ThreeElements } from "@react-three/fiber";
import { useImperativeHandle, useRef, type FC, type Ref } from "react";
import type { Group } from "three";
import type { Air } from "../stateLayout";
import { Simulation, type PilotInput, type Placed } from "../Simulation";
import type { Aircraft } from "../types";

// The friendly API
// See docs/design/flight-model.md

/**
 * What a `<FlightModel>`'s ref holds: the simulation, to steer and to read.
 */
export type FlightModelHandle = Simulation;

/**
 * Props for `<FlightModel>`: every `<group>` prop but where it is, and these.
 */
export type FlightModelProps = Omit<
  ThreeElements["group"],
  "ref" | "position" | "rotation" | "quaternion"
> & {
  /** What flies, from `createAircraft`. Another one starts over */
  aircraft: Aircraft;

  /** Where it starts. Read once: `ref.current.place()` moves it after */
  initial?: Placed;

  /**
   * What the pilot does, read every frame: the throttle, the stick, the
   * pedals. Or tell the ref's `input()`
   */
  input?: () => Partial<PilotInput>;

  /** The day and its wind. Compared field by field */
  air?: Partial<Air>;

  /** Steps a second. 240 by default. Read once */
  stepHertz?: number;

  /** Makes a worker to fly in, for a page with many. Read once */
  worker?: () => Worker;

  /** Hold it where it is */
  paused?: boolean;

  /** The flight to write. By default the nearest `<FlightProvider>`'s */
  flight?: Flight | null;

  ref?: Ref<FlightModelHandle | null>;
};

/**
 * One aircraft, flown.
 * @param props The aircraft, where it starts and what it is told
 * @returns The group
 * @example
 * ```tsx
 * import { FlightModel } from "@aeronautic/flight-model/react";
 * import type { Aircraft } from "@aeronautic/flight-model";
 * import type { Object3D } from "three";
 *
 * declare const aircraft: Aircraft;
 *
 * export const Jet = ({ model }: { model: Object3D }) => (
 *   <FlightModel aircraft={aircraft} input={() => ({ throttle: 0.9 })}>
 *     <primitive object={model} />
 *   </FlightModel>
 * );
 * ```
 */
export const FlightModel: FC<FlightModelProps> = ({
  aircraft,
  initial,
  input,
  air,
  stepHertz,
  worker,
  paused = false,
  flight,
  ref,
  children,
  ...groupProps
}) => {
  const provided = useFlightStore();
  const store = flight === undefined ? provided : flight;

  // Before a tracker, and before anything that reads the flight
  const order = useFrameOrder(-2);
  const group = useRef<Group>(null);

  // Read in the frame, so writing them inline is fine
  const latest = useRef({ input, air });

  latest.current = { input, air };

  const simulation = useInstance(() => {
    const created = new Simulation({ aircraft, air, stepHertz, worker });

    created.place(initial ?? {});

    return created;
  }, [aircraft]);

  useImperativeHandle(ref, () => simulation, [simulation]);

  useFrame((_unused, delta) => {
    if (!group.current) return;

    const { input: asked, air: day } = latest.current;

    if (day) Object.assign(simulation.air, day);
    if (asked) simulation.input(asked());
    if (!paused) simulation.update(delta);

    simulation.pose(group.current);

    if (store) simulation.write(store);
  }, order);

  return (
    <group ref={group} {...groupProps}>
      {children}
    </group>
  );
};
