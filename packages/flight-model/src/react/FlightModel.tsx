import { effectClock, type Flight } from "@aeronautic/core";
import {
  splitSettings,
  useEffectFlight,
  useFrameOrder,
  useInstance,
  useSettings,
  useWarnWhenInitialPropChanges,
} from "@aeronautic/core/react";
import { useFrame, type ThreeElements } from "@react-three/fiber";
import {
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  type FC,
  type Ref,
} from "react";
import type { Group } from "three";
import {
  defaultFlightModelSettings,
  FlightModel as Core,
  type FlightModelSettings,
  type PilotInput,
} from "../FlightModel";
import type { Placed } from "../placed";
import type { Carried } from "../capture/additions";
import type { Aircraft } from "../types";
import { FlightModelStoreProvider } from "./flightModelStore";

const SETTINGS = defaultFlightModelSettings();

// The friendly API
// See docs/design/flight-model.md

/**
 * What a `<FlightModel>`'s ref holds: the model, to steer and to read.
 */
export type FlightModelHandle = Core;

/**
 * Props for `<FlightModel>`: every `<group>` prop but where it is, the
 * day's settings, and these.
 */
export type FlightModelProps = Omit<
  ThreeElements["group"],
  "ref" | "position" | "rotation" | "quaternion"
> &
  FlightModelSettings & {
    /** What flies, from `createAircraft`. Another one starts over */
    aircraft: Aircraft;

    /** Where it starts. Read once: `place()` moves it after */
    initialPlacement?: Placed;

    /**
     * What the pilot does, read every frame: the throttle, the stick, the
     * pedals. Or tell the ref's `input()`
     */
    input?: () => Partial<PilotInput>;

    /**
     * What it carries or has open, by the names it was captured with, and how
     * much of each: `{ "bay open": 1 }`. They drag, and weigh what they were
     * captured with. Its shape alone by default
     */
    carried?: Carried;

    /** Steps a second. 240 by default. Read once */
    initialStepHertz?: number;

    /** Makes a worker to fly in, for a page with many. Read once */
    createWorker?: () => Worker;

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
  initialPlacement,
  input,
  carried,
  initialStepHertz,
  createWorker,
  paused = false,
  flight: givenFlight,
  ref,
  children,
  ...rest
}) => {
  const [settings, groupProps] = splitSettings(SETTINGS, rest);
  const flight = useEffectFlight(givenFlight);

  useWarnWhenInitialPropChanges(
    "FlightModel",
    "initialPlacement",
    initialPlacement,
  );
  useWarnWhenInitialPropChanges(
    "FlightModel",
    "initialStepHertz",
    initialStepHertz,
  );

  // Before a tracker, and before anything that reads the flight
  const order = useFrameOrder(-2);
  const group = useRef<Group>(null);

  // Read in the frame, so writing it inline is fine
  const latestInput = useRef(input);

  latestInput.current = input;

  const model = useInstance(() => {
    const created = new Core({
      ...settings,
      aircraft,
      stepHertz: initialStepHertz,
      worker: createWorker,
    });

    created.place(initialPlacement ?? {});

    return created;
  }, [aircraft]);

  useSettings(model, settings);
  useLayoutEffect(() => model.carry(carried ?? {}), [model, carried]);
  useImperativeHandle(ref, () => model, [model]);

  useFrame((_unused, delta) => {
    if (!group.current) return;

    if (latestInput.current) model.input(latestInput.current());
    if (!paused) model.update(delta * effectClock.timeScale);

    model.pose(group.current);

    if (flight) model.write(flight);
  }, order);

  return (
    <group ref={group} {...groupProps}>
      <FlightModelStoreProvider instance={model}>
        {children}
      </FlightModelStoreProvider>
    </group>
  );
};
