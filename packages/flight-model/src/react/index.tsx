import type { Flight } from "@aeronautic/core";
import { useFlightStore, useFrameOrder } from "@aeronautic/core/react";
import { useFrame, type ThreeElements } from "@react-three/fiber";
import {
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
  type FC,
  type Ref,
} from "react";
import type { Group } from "three";
import type { Air } from "../dynamics";
import {
  Simulation,
  type PilotInput,
  type Placed,
  type SimulationOptions,
} from "../simulation";
import type { Aircraft } from "../types";

// The friendly API
//
// `<FlightModel>` is a group that flies: put the model and its effects in it.
// It is moved first thing in the frame and writes the nearest flight, so
// everything that reads one follows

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
  /** What flies, from `create_aircraft`. Another one starts over */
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
  stepHz?: number;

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
 */
export const FlightModel: FC<FlightModelProps> = ({
  aircraft,
  initial,
  input,
  air,
  stepHz: step_hz,
  worker,
  paused = false,
  flight,
  ref,
  children,
  ...group_props
}) => {
  const provided = useFlightStore();
  const store = flight === undefined ? provided : flight;

  // Before a tracker, and before anything that reads the flight
  const order = useFrameOrder(-2);
  const group = useRef<Group>(null);
  const [simulation, set_simulation] = useState<Simulation | null>(null);

  // Read in the frame, or at the start, so writing them inline is fine
  const latest = useRef({ initial, input, air, step_hz, worker });

  latest.current = { initial, input, air, step_hz, worker };

  useLayoutEffect(() => {
    const now = latest.current;
    const options: SimulationOptions = {
      aircraft,
      air: now.air,
      stepHz: now.step_hz,
      worker: now.worker,
    };
    const created = new Simulation(options);

    created.place(now.initial ?? {});
    set_simulation(created);

    return () => {
      set_simulation(null);
      created.dispose();
    };
  }, [aircraft]);

  useImperativeHandle<Simulation | null, Simulation | null>(
    ref,
    () => simulation,
    [simulation],
  );

  useFrame((_, delta) => {
    if (!simulation || !group.current) return;

    const { input: asked, air: day } = latest.current;

    if (day) Object.assign(simulation.air, day);
    if (asked) simulation.input(asked());
    if (!paused) simulation.update(delta);

    simulation.pose(group.current);

    if (store) simulation.write(store);
  }, order);

  return (
    <group ref={group} {...group_props}>
      {children}
    </group>
  );
};
