import { Airframe, AirframeDefaults } from "@aeronautic/controls/react";
import { useFrameOrder, useInstance } from "@aeronautic/core/react";
import type { PilotInput, WheelInput } from "@aeronautic/flight-model";
import {
  FlightModel,
  type FlightModelHandle,
} from "@aeronautic/flight-model/react";
import type { Tire as TireSettings } from "@aeronautic/tires";
import { wheelInertia } from "@aeronautic/tires/physics";
import { Tire, Tires } from "@aeronautic/tires/react";
import { useFrame } from "@react-three/fiber";
import { type FC, type RefObject, useRef } from "react";
import { Object3D } from "three";
import { Exhaust } from "../shared/exhaust";
import { useFighter } from "../shared/fighter";
import { useAircraft } from "../shared/flown-aircraft";
import { useOrbit } from "../shared/orbit";
import { Chase } from "./chase";
import { Runway } from "./runway";
import { RUNWAY_STARTS, type RunwayStartName } from "./runway-starts";

const makeWorker = () =>
  new Worker(new URL("flight.worker.ts", import.meta.url), { type: "module" });

/**
 * Its wheels as the model has them, but for the main ones, which it draws 2.5 m
 * behind where it balances. A real fighter's are about a meter behind: from
 * further back no elevon lifts the nose.
 */
const WHEELS: readonly WheelInput[] = [
  { at: [-1.44, -2.15, 1.1], radiusMeters: 0.276 },
  { at: [1.44, -2.15, 1.1], radiusMeters: 0.276 },
  { at: [0, -2.14, -6.35], radiusMeters: 0.286 },
];

/** The nodes that hold their tires, in the same order. */
const TIRES = ["GEAR_Main_Tire_L", "GEAR_Main_Tire_R", "GEAR_Nose_Tire_C"];

/** The model's wheels are small for its 20 tonnes: they spin up as a real one's. */
const WHEEL_INERTIA = wheelInertia(0.38, 0.25);

const SUN_DIRECTION = [-5, 10, 5] as const;

/** Its origin lower than this over the runway, it is not on its wheels. */
const CRASHED_METERS = 1;

/** Its tires, on the runway when the flight model has them there. */
const PressedTires: FC<{
  model: RefObject<FlightModelHandle | null>;
  isWet: boolean;
}> = ({ model, isWet }) => {
  const { nodes } = useFighter();
  const tires = useRef<(TireSettings | null)[]>([]);

  useFrame(() => {
    for (let wheel = 0; wheel < TIRES.length; wheel++) {
      const tire = tires.current[wheel];

      if (tire) model.current?.writeWheel(tire, wheel);
    }
  }, useFrameOrder(-1));

  return (
    <Tires waterDepthMeters={isWet ? 0.002 : 0} sunDirection={SUN_DIRECTION}>
      {TIRES.map((name, wheel) => (
        <Tire
          key={name}
          ref={(tire) => {
            tires.current[wheel] = tire;
          }}
          target={nodes[name]}
          radiusMeters={WHEELS[wheel].radiusMeters}
          momentOfInertiaKilogramSquareMeters={WHEEL_INERTIA}
        />
      ))}
    </Tires>
  );
};

type RunwayFighterProps = {
  /** What the pilot does, read each step */
  pilot: RefObject<Partial<PilotInput>>;
  model: RefObject<FlightModelHandle | null>;
  start: RunwayStartName;
  isWet: boolean;
};

/** The fighter on a runway, standing on the wheels that its smoke comes from. */
export const RunwayFighter: FC<RunwayFighterProps> = ({
  pilot,
  model,
  start,
  isWet,
}) => {
  const { scene, animations } = useFighter();
  const { aircraft } = useAircraft(scene, true, WHEELS);
  const body = useInstance(() => new Object3D(), []);
  const chase = useInstance(() => new Chase(), []);
  const orbit = useOrbit();

  // After the aircraft has flown, before what is drawn round it
  const order = useFrameOrder(-1);

  useFrame(({ camera }) => {
    if (!model.current) return;

    model.current.pose(body);
    if (body.position.y < CRASHED_METERS) {
      model.current.place(RUNWAY_STARTS[start].place);
    }

    chase.follow(body.position, camera, orbit);
  }, order);

  return (
    <>
      <Runway isWet={isWet} />
      <FlightModel
        key={start}
        ref={model}
        aircraft={aircraft}
        groundY={0}
        groundFriction={isWet ? 0.35 : 0.7}
        initialPlacement={RUNWAY_STARTS[start].place}
        input={() => pilot.current}
        createWorker={makeWorker}
      >
        <primitive object={scene} />
        <Airframe object={scene} animations={animations}>
          <AirframeDefaults>
            <Exhaust />
          </AirframeDefaults>
        </Airframe>
        <PressedTires model={model} isWet={isWet} />
      </FlightModel>
    </>
  );
};
