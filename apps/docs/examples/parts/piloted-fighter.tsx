import { AfterburnerBatch } from "@aeronautic/afterburner/react";
import { Airframe, AirframeDefaults } from "@aeronautic/controls/react";
import { useFrameOrder, useInstance } from "@aeronautic/core/react";
import type { PilotInput, Placed } from "@aeronautic/flight-model";
import {
  FlightModel,
  type FlightModelHandle,
} from "@aeronautic/flight-model/react";
import { Lights } from "@aeronautic/lights/react";
import {
  WingVapor,
  WingVaporCapture,
  WingVaporDefaults,
} from "@aeronautic/wing-vapor/react";
import { Anchor, useEarth } from "@earthkit/globe/react";
import { useFrame } from "@react-three/fiber";
import { type FC, type RefObject, Suspense } from "react";
import {
  type Group,
  Object3D,
  type PerspectiveCamera,
  type Vector3Tuple,
} from "three";
import type { AtmosphereLighting } from "../shared/atmosphere-meter";
import { LUMINANCE_SCALE, PLUME_EXPOSURE } from "../shared/atmosphere-units";
import { useChaseCamera } from "../shared/chase-camera";
import { Exhaust } from "../shared/exhaust";
import {
  useFlyingFighter,
  useGlassInDepth,
  useLensesUnlit,
} from "../shared/fighter";
import { ALL_LIGHTS_ON, FighterLights } from "../shared/fighter-lights";
import { useAircraft } from "../shared/flown-aircraft";
import { TrailingFrame } from "../shared/trailing-frame";
import { useWorldReady } from "../shared/world-ready";
import { GroundWatch } from "./ground-watch";
import { CENTER } from "./yokohama";

/** Over the hills, the low sun behind, Minato Mirai's towers and the bay ahead. */
export const START: Placed & { throttle: number } = {
  position: [-5000, 700, 1500],
  headingDegrees: 63,
  airspeedMetersPerSecond: 200,
  throttle: 0.9,
};

/** Behind and over it, near enough for the vapour. */
const CAMERA = {
  position: [-7, 6, 27] as Vector3Tuple,
  target: [0, 1.5, -4] as Vector3Tuple,
  distances: [12, 400] as const,
};

/** The planet to its limb, and the fighter at arm's length. */
const NEAR_METERS = 1;
const FAR_METERS = 1e8;

/** How long it waits for the ground: flown on, it asks for more of it. */
const LONGEST_HOLD_SECONDS = 15;

/** East, north and up as the flight model has them: +Y up, -Z north. */
const NORTH_AHEAD = Math.PI / 2;
const FORWARD: Vector3Tuple = [0, 0, -1];

/** What `Lights` draws in the air: the landing and taxi lights are stowed. */
const IN_THE_AIR = { ...ALL_LIGHTS_ON, landing: false, taxi: false };

type FlownProps = {
  /** What the pilot does, read each step */
  pilot: RefObject<Partial<PilotInput>>;
  model: RefObject<FlightModelHandle | null>;
  light: AtmosphereLighting | null;
  temperatureOffsetKelvin: number;
};

/** The fighter, flying itself, with all that is drawn on it. */
const FlownFighter: FC<FlownProps> = ({
  pilot,
  model,
  light,
  temperatureOffsetKelvin,
}) => {
  const { scene, nodes, animations } = useFlyingFighter();
  const { shape, aircraft } = useAircraft(scene, true);
  const isReady = useWorldReady(LONGEST_HOLD_SECONDS);

  useLensesUnlit(scene);
  useGlassInDepth(scene);

  return (
    <FlightModel
      ref={model}
      aircraft={aircraft}
      initialPlacement={START}
      input={() => pilot.current}
      paused={!isReady}
      temperatureOffsetKelvin={temperatureOffsetKelvin}
    >
      <primitive object={scene} />
      <AfterburnerBatch preset="afterburner" exposure={PLUME_EXPOSURE}>
        <Airframe object={scene} animations={animations}>
          <AirframeDefaults vectoring>
            <Exhaust />
          </AirframeDefaults>
        </Airframe>
      </AfterburnerBatch>
      <Lights exposure={LUMINANCE_SCALE}>
        <FighterLights nodes={nodes} switches={IN_THE_AIR} />
      </Lights>
      {light && (
        <WingVapor
          sunDirection={light.sunDirection}
          sunColor={light.sun}
          sunIntensity={1}
          skyColor={light.sky}
          skyIntensity={1}
          forward={FORWARD}
        >
          <WingVaporCapture measured={shape.wing} />
          <WingVaporDefaults />
        </WingVapor>
      )}
    </FlightModel>
  );
};

/**
 * The fighter over the harbour, flown by the pilot, the camera behind it. It
 * is placed in metres round the harbour's middle by earthkit's `<Anchor>`.
 */
export const PilotedFighter: FC<
  FlownProps & {
    /** Where it is, for the light to be read there */
    place: RefObject<Group | null>;
  }
> = ({ place, ...flown }) => {
  const { model } = flown;
  const earth = useEarth();
  const chase = useChaseCamera(CAMERA);
  const body = useInstance(() => new Object3D(), []);
  const trailing = useInstance(() => new TrailingFrame(), []);
  const ground = useInstance(() => new GroundWatch(earth, CENTER), [earth]);

  // After the aircraft has flown, before earthkit picks the camera's tiles
  const order = useFrameOrder(-1);

  useFrame(({ camera }, deltaSeconds) => {
    if (!place.current || !model.current) return;

    model.current.pose(body);

    if (ground.isLost(deltaSeconds, body.position)) {
      model.current.place(START);
      model.current.pose(body);
      trailing.restart();
    }

    trailing.follow(deltaSeconds, body, place.current);

    const eye = camera as PerspectiveCamera;

    if (eye.far !== FAR_METERS) {
      eye.near = NEAR_METERS;
      eye.far = FAR_METERS;
      eye.updateProjectionMatrix();
    }

    chase.follow(eye, place.current);
  }, order);

  return (
    <Anchor position={[CENTER.longitudeDegrees, CENTER.latitudeDegrees, 0]}>
      <group rotation-x={NORTH_AHEAD}>
        <group ref={place} />
        <Suspense fallback={null}>
          <FlownFighter {...flown} />
        </Suspense>
      </group>
    </Anchor>
  );
};
