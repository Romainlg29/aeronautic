import type { Flight } from "@aeronautic/core";
import { FlightProvider, useInstance, Volumes } from "@aeronautic/core/react";
import { useFrame, useThree } from "@react-three/fiber";
import {
  createContext,
  type FC,
  type ReactNode,
  Suspense,
  useContext,
  useLayoutEffect,
  useMemo,
  useState,
} from "react";
import type { PerspectiveCamera, Vector3Tuple } from "three";
import type { AtmosphereLighting } from "./atmosphere-meter";
import { withGlare } from "./atmosphere-output";
import type { AtmospherePlace } from "./earth-frame";
import { Orbit } from "./orbit";
import { SceneAtmosphere } from "./scene-atmosphere";
import { ExampleCanvas, type StageProps } from "./stage";

const TARGET: Vector3Tuple = [0, 0, 8];

const LightingContext = createContext<AtmosphereLighting | null>(null);

/**
 * The light at the aircraft, or null until the atmosphere has measured it.
 * Renders only when the sun or the altitude move.
 */
const useAtmosphereLighting = () => useContext(LightingContext);

/**
 * The atmosphere's light as an effect's settings: the sun as an irradiance and the
 * sky as a radiance, both already in the atmosphere's units.
 */
export const useAtmosphereLook = () => {
  const lighting = useAtmosphereLighting();

  return useMemo(
    () =>
      lighting
        ? {
            sunDirection: lighting.sunDirection,
            sunColor: lighting.sun,
            sunIntensity: 1,
            skyColor: lighting.sky,
            skyIntensity: 1,
          }
        : undefined,
    [lighting],
  );
};

type AtmosphereProps = Pick<AtmospherePlace, "sunElevationDegrees"> &
  Partial<AtmospherePlace> & {
    /** What everything in it flies, and how high the scene is */
    flight?: Flight;
    children?: ReactNode;
  };

/**
 * Earthkit's atmosphere round the scene, with the aeronautic effects drawn into
 * it: its sky and air under the plumes and the vapour, its sun on the scene,
 * and the camera metering its light. With a `flight` the scene is as high as it.
 */
const Atmosphere: FC<AtmosphereProps> = ({
  sunElevationDegrees,
  sunAzimuthDegrees = 200,
  altitudeMeters = 0,
  flight,
  children,
}) => {
  const { renderer, scene } = useThree();
  const [lighting, setLighting] = useState<AtmosphereLighting | null>(null);
  const atmosphere = useInstance(
    () => new SceneAtmosphere(renderer),
    [renderer],
  );

  useLayoutEffect(() => {
    atmosphere.onLighting = setLighting;

    return atmosphere.connect(scene);
  }, [atmosphere, scene]);

  useLayoutEffect(() => {
    Object.assign(atmosphere.place, {
      sunElevationDegrees,
      sunAzimuthDegrees,
      altitudeMeters,
    });
  }, [atmosphere, sunElevationDegrees, sunAzimuthDegrees, altitudeMeters]);

  useFrame(({ camera }) => {
    if (flight) atmosphere.place.altitudeMeters = flight.values.altitudeMeters;

    atmosphere.update(camera as PerspectiveCamera);
  });

  return (
    <>
      <primitive object={atmosphere.sun} />
      <Volumes
        initialBackdropNode={atmosphere.backdrop}
        initialOutputNode={withGlare}
      >
        <LightingContext value={lighting}>{children}</LightingContext>
      </Volumes>
    </>
  );
};

export type AtmosphereStageProps = AtmosphereProps &
  Pick<StageProps, "camera" | "target" | "fov" | "overlay">;

/**
 * A live example's canvas under earthkit's atmosphere: the docs' usual stage,
 * with the atmosphere's sky, light and grade in place of its own.
 */
export const AtmosphereStage: FC<AtmosphereStageProps> = ({
  camera,
  target = TARGET,
  fov,
  overlay,
  flight,
  children,
  ...place
}) => {
  const scene = (
    <Atmosphere flight={flight} {...place}>
      <Suspense fallback={null}>{children}</Suspense>
    </Atmosphere>
  );

  return (
    <ExampleCanvas
      camera={camera}
      fov={fov}
      overlay={overlay}
      reversedDepthBuffer
    >
      {flight ? (
        <FlightProvider flight={flight}>{scene}</FlightProvider>
      ) : (
        scene
      )}
      <Orbit target={target} />
    </ExampleCanvas>
  );
};
