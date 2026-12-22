import { humidityOverWater } from "@aeronautic/contrails/physics";
import type { Flight } from "@aeronautic/core";
import { FlightProvider, webgpuGl } from "@aeronautic/core/react";
import { Canvas, useThree } from "@react-three/fiber";
import { type FC, Suspense, useEffect, useRef } from "react";
import type { Vector3Tuple } from "three";
import { Grade, Reflections } from "@/examples/shared/grade";
import { Orbit, useOrbit } from "@/examples/shared/orbit";
import { Sky as SkyLight } from "@/examples/shared/sky";
import { CAMERA_FAR_METERS } from "@/lib/camera";
import { AIR, type Level, type Sky } from "./flight-plan";
import { FlyingFighter } from "./flying-fighter";
import type { Pilot } from "./pilot";
import { LANDING_NIGHT, SUN } from "./skies";

/**
 * The ISA tropopause, in air 112 % saturated over ice: cold enough for the
 * exhaust to make a contrail, humid enough for it to stay.
 */
const HIGH_AIR = {
  altitudeMeters: 11_000,
  temperatureOffsetKelvin: 0,
  relativeHumidity: humidityOverWater(1.12, 216.65),
};

/**
 * Where the camera is: astern for the plumes down low, ahead up high, the
 * trails running away behind it towards the sun.
 */
const VIEWS: Record<Level, Vector3Tuple> = {
  low: [16, 5, 24],
  high: [30, 8, -45],
};

/** A little below it, so it sits above the page's title. */
const TARGET: Vector3Tuple = [0, -5, 4];

/** Moves the camera to the level's view when the level changes, not before. */
const Viewpoint: FC<{ level: Level }> = ({ level }) => {
  const camera = useThree((state) => state.camera);
  const orbit = useOrbit();
  const shown = useRef(level);

  useEffect(() => {
    if (shown.current === level) return;

    shown.current = level;
    camera.position.set(...VIEWS[level]);
    orbit?.update();
  }, [camera, orbit, level]);

  return null;
};

type FlightSceneProps = {
  sky: Sky;
  level: Level;
  flight: Flight;
  pilot: Pilot;

  /** Called once the aircraft is there to be seen */
  onReady: () => void;
};

/** Says when what it is suspended with has loaded. */
const Ready: FC<Pick<FlightSceneProps, "onReady">> = ({ onReady }) => {
  useEffect(onReady, [onReady]);

  return null;
};

/**
 * The landing page's sky: the fighter, fullscreen, flown from the keyboard and
 * looked round with the mouse.
 */
const FlightScene: FC<FlightSceneProps> = ({
  sky,
  level,
  flight,
  pilot,
  onReady,
}) => {
  useEffect(() => {
    flight.set(level === "high" ? HIGH_AIR : AIR);
  }, [flight, level]);

  return (
    <Canvas
      dpr={[1, 1.25]}
      camera={{
        position: VIEWS.low,
        fov: 40,
        near: 0.1,
        far: CAMERA_FAR_METERS,
      }}
      renderer={webgpuGl()}
    >
      <Grade>
        <SkyLight
          day={sky === "day"}
          nightPalette={LANDING_NIGHT}
          sunPosition={SUN}
        />
        <Reflections />
        {/* Context may not cross into the canvas: the same flight again */}
        <FlightProvider flight={flight}>
          <Suspense fallback={null}>
            <FlyingFighter {...pilot} />
            <Ready onReady={onReady} />
          </Suspense>
        </FlightProvider>
        <Orbit
          target={TARGET}
          enablePan={false}
          minDistance={10}
          maxDistance={90}
        />
        <Viewpoint level={level} />
      </Grade>
    </Canvas>
  );
};

export default FlightScene;
