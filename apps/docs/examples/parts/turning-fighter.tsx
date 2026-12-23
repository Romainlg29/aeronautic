import { AfterburnerBatch } from "@aeronautic/afterburner/react";
import { Airframe, AirframeDefaults } from "@aeronautic/controls/react";
import { type Flight, STANDARD_GRAVITY } from "@aeronautic/core";
import { useFlight, useInstance } from "@aeronautic/core/react";
import { Lights } from "@aeronautic/lights/react";
import {
  WingVapor,
  WingVaporCapture,
  WingVaporDefaults,
} from "@aeronautic/wing-vapor/react";
import { Anchor, useEarthLoaded } from "@earthkit/globe/react";
import { useFrame } from "@react-three/fiber";
import { type FC, type RefObject, Suspense, useRef } from "react";
import type { Group, PerspectiveCamera, Vector3Tuple } from "three";
import type { AtmosphereLighting } from "../shared/atmosphere-meter";
import { LUMINANCE_SCALE, PLUME_EXPOSURE } from "../shared/atmosphere-units";
import { useChaseCamera } from "../shared/chase-camera";
import { Exhaust } from "../shared/exhaust";
import {
  airframeOnly,
  useFlyingFighter,
  useLensesUnlit,
} from "../shared/fighter";
import { ALL_LIGHTS_ON, FighterLights } from "../shared/fighter-lights";
import { LevelTurn } from "./level-turn";
import { CENTER, SEA_LEVEL_METERS } from "./tokyo-bay";

const FORWARD: Vector3Tuple = [0, 0, -1];
const RADIUS_METERS = 1200;
const START_RADIANS = 0.2;

/** Off the lead's wing, near enough for the vapour, the city past it. */
const CAMERA = {
  position: [-17, 7, 21] as Vector3Tuple,
  target: [0, 0, 1] as Vector3Tuple,
  distances: [12, 400] as const,
};

/** The planet to its limb, and the fighter at arm's length. */
const NEAR_METERS = 1;
const FAR_METERS = 1e8;

/** A tab that slept does not fly on for as long. */
const LONGEST_STEP_SECONDS = 0.1;

/** How long it waits for the ground: flown on, it asks for more of it. */
const LONGEST_HOLD_SECONDS = 15;

/** What `Lights` draws in the air: the landing and taxi lights are stowed. */
const IN_THE_AIR = { ...ALL_LIGHTS_ON, landing: false, taxi: false };

/** The fighter with all that is drawn on it, in the light where it is. */
const Fighter: FC<{ light: AtmosphereLighting | null }> = ({ light }) => {
  const { scene, nodes, animations } = useFlyingFighter();

  useLensesUnlit(scene);

  return (
    <>
      <primitive object={scene} />
      <AfterburnerBatch preset="afterburner" exposure={PLUME_EXPOSURE}>
        <Airframe object={scene} animations={animations}>
          <AirframeDefaults>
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
          <WingVaporCapture object={scene} filter={airframeOnly} />
          <WingVaporDefaults />
        </WingVapor>
      )}
    </>
  );
};

const useTurn = (flight: Flight) =>
  useInstance(() => {
    const turn = new LevelTurn(
      RADIUS_METERS,
      flight.values.airspeedMetersPerSecond,
      START_RADIANS,
    );

    flight.set({
      loadFactor: turn.loadFactor,
      pitchRateRadiansPerSecond:
        (turn.loadFactor * STANDARD_GRAVITY) / turn.airspeedMetersPerSecond,
    });

    return turn;
  }, [flight]);

/**
 * The fighter in a hard turn over the bay, the camera with it. It is placed in
 * metres east, north and up of the bay by earthkit's `<Anchor>`.
 */
export const TurningFighter: FC<{
  /** Where it is, for the light to be read there */
  place: RefObject<Group | null>;
  light: AtmosphereLighting | null;
}> = ({ place, light }) => {
  const flight = useFlight();
  const turn = useTurn(flight);
  const chase = useChaseCamera(CAMERA);
  const banked = useRef<Group>(null);
  const isLoaded = useEarthLoaded();
  const heldSeconds = useRef(0);

  // Before earthkit picks the tiles to load for the camera
  useFrame(
    ({ camera }, deltaSeconds) => {
      if (!place.current || !banked.current) return;

      const seconds = Math.min(deltaSeconds, LONGEST_STEP_SECONDS);

      const isHeld = !isLoaded && heldSeconds.current < LONGEST_HOLD_SECONDS;

      if (isHeld) heldSeconds.current += seconds;

      turn.fly(
        isHeld ? 0 : seconds,
        flight.values.altitudeMeters,
        place.current,
        banked.current,
      );
      banked.current.rotation.x = flight.values.angleOfAttackRadians;

      const eye = camera as PerspectiveCamera;

      if (eye.far !== FAR_METERS) {
        eye.near = NEAR_METERS;
        eye.far = FAR_METERS;
        eye.updateProjectionMatrix();
      }

      chase.follow(eye, place.current);
    },
    { before: "update" },
  );

  return (
    <Anchor
      position={[
        CENTER.longitudeDegrees,
        CENTER.latitudeDegrees,
        SEA_LEVEL_METERS,
      ]}
    >
      <group ref={place}>
        <group ref={banked} rotation-order="ZXY">
          <Suspense fallback={null}>
            <Fighter light={light} />
          </Suspense>
        </group>
      </group>
    </Anchor>
  );
};
