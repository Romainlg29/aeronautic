import { resolveAfterburnerParams } from "@aeronautic/afterburner";
import { findSurfaces } from "@aeronautic/controls";
import { Airframe, AirframeDefaults } from "@aeronautic/controls/react";
import { degreesToRadians } from "@aeronautic/core";
import { useFrameOrder, useInstance } from "@aeronautic/core/react";
import {
  buildAircraft,
  measureShape,
  type PilotInput,
} from "@aeronautic/flight-model";
import {
  FlightModel,
  type FlightModelHandle,
} from "@aeronautic/flight-model/react";
import {
  WingVapor,
  WingVaporCapture,
  WingVaporDefaults,
} from "@aeronautic/wing-vapor/react";
import { useFrame } from "@react-three/fiber";
import { type FC, type RefObject, useMemo, useRef } from "react";
import {
  type Camera,
  type GridHelper,
  Object3D,
  Vector3,
  type Vector3Tuple,
} from "three";
import type { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { Exhaust } from "../shared/exhaust";
import { airframeOnly, useFighter } from "../shared/fighter";
import { useOrbit } from "../shared/orbit";
import { type StartName, STARTS } from "./starts";

/** The engine the plumes draw, sized as the exit modelled. */
const ENGINE = resolveAfterburnerParams({ nozzleRadiusMeters: 0.29 });
const ENGINES_AT: Vector3Tuple[] = [
  [-0.75, 0.05, 7],
  [0.75, 0.05, 7],
];

/** The gimbal's own limits, as the model gives them. */
const GIMBAL = {
  pitchRadians: degreesToRadians(4),
  yawRadians: degreesToRadians(9.5),
};

const GRID_SQUARE_METERS = 500;
const LOWEST_METERS = 30;

const makeWorker = () =>
  new Worker(new URL("flight.worker.ts", import.meta.url), { type: "module" });

/** The fighter as what flies: its shape off the model, its thrust its plumes'. */
const useAircraft = (scene: Object3D, isVectoring: boolean) => {
  // Before the surfaces are driven: measured as the model rests
  const shape = useMemo(
    () =>
      measureShape(scene, {
        filter: airframeOnly,
        surfaces: findSurfaces(scene),
      }),
    [scene],
  );

  const aircraft = useMemo(
    () =>
      buildAircraft(shape, {
        massKilograms: 20_000,
        engines: ENGINES_AT.map((at) => ({
          settings: ENGINE,
          at,
          vectoring: isVectoring ? GIMBAL : undefined,
        })),
      }),
    [shape, isVectoring],
  );

  return { shape, aircraft };
};

/** Takes the camera along with what it watches, wherever it is turned to. */
class Chase {
  protected readonly seen = new Vector3();
  protected isStarted = false;

  /** @hot */
  follow(at: Vector3, camera: Camera, orbit: OrbitControls | null) {
    if (this.isStarted && orbit) {
      camera.position.add(at).sub(this.seen);
      orbit.target.copy(at);
      orbit.update();
    }

    this.isStarted = true;
    this.seen.copy(at);
  }
}

type FlownFighterProps = {
  /** What the pilot does, read each step */
  pilot: RefObject<Partial<PilotInput>>;
  model: RefObject<FlightModelHandle | null>;
  start: StartName;
  isVectoring: boolean;
};

/** The fighter, flying itself, the camera with it and a grid on the ground. */
export const FlownFighter: FC<FlownFighterProps> = ({
  pilot,
  model,
  start,
  isVectoring,
}) => {
  const { scene, animations } = useFighter();
  const { shape, aircraft } = useAircraft(scene, isVectoring);
  const body = useInstance(() => new Object3D(), []);
  const chase = useInstance(() => new Chase(), []);
  const grid = useRef<GridHelper>(null);
  const orbit = useOrbit();

  // After the aircraft has flown, before what is drawn round it
  const order = useFrameOrder(-1);

  useFrame(({ camera }) => {
    if (!model.current) return;

    model.current.pose(body);

    const { x, y, z } = body.position;

    // Into the ground: up again
    if (y < LOWEST_METERS) model.current.place(STARTS[start].place);

    chase.follow(body.position, camera, orbit);
    grid.current?.position.set(
      Math.round(x / GRID_SQUARE_METERS) * GRID_SQUARE_METERS,
      0,
      Math.round(z / GRID_SQUARE_METERS) * GRID_SQUARE_METERS,
    );
  }, order);

  return (
    <>
      <FlightModel
        key={start}
        ref={model}
        aircraft={aircraft}
        initialPlacement={STARTS[start].place}
        input={() => pilot.current}
        createWorker={makeWorker}
      >
        <primitive object={scene} />
        <Airframe object={scene} animations={animations}>
          <AirframeDefaults vectoring={isVectoring}>
            <Exhaust />
          </AirframeDefaults>
        </Airframe>
        <WingVapor>
          <WingVaporCapture measured={shape.wing} />
          <WingVaporDefaults />
        </WingVapor>
      </FlightModel>
      <gridHelper ref={grid} args={[60_000, 120, "#4f74a3", "#4f74a3"]} />
    </>
  );
};
