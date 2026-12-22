import type { Flight } from "@aeronautic/core";
import {
  FlightProvider,
  useFlightStore,
  useInstance,
  Volumes,
} from "@aeronautic/core/react";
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
import type { Vector3Tuple } from "three";
import type { AtmosphereLighting } from "./atmosphere-meter";
import { underAtmosphere, withGlare } from "./atmosphere-output";
import { Orbit } from "./orbit";
import { type AtmospherePlace, SceneAtmosphere } from "./scene-atmosphere";
import { ExampleCanvas, type StageProps } from "./stage";

const TARGET: Vector3Tuple = [0, 0, 8];

const LightingContext = createContext<AtmosphereLighting | null>(null);

/**
 * The light at the aircraft, or null until the atmosphere has measured it.
 * Renders only when the sun or the altitude move.
 */
const useAtmosphereLighting = () => useContext(LightingContext);

/**
 * The atmosphere's light as an effect's look: the sun as an irradiance and the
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
  Partial<AtmospherePlace> & { children?: ReactNode };

/**
 * Takram's atmosphere round the scene, with the aeronautic effects drawn into
 * it: its sky and air under the plumes and the vapour, its sun on the scene,
 * and the camera metering its light. Inside a `<FlightProvider>` the scene is
 * as high as the flight is.
 */
const Atmosphere: FC<AtmosphereProps> = ({
  sunElevationDegrees,
  sunAzimuthDegrees = 200,
  latitudeDegrees = 35,
  longitudeDegrees = 139,
  altitudeMeters = 0,
  children,
}) => {
  const { renderer, scene } = useThree();
  const flight = useFlightStore();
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
      latitudeDegrees,
      longitudeDegrees,
      altitudeMeters,
    });
  }, [
    atmosphere,
    sunElevationDegrees,
    sunAzimuthDegrees,
    latitudeDegrees,
    longitudeDegrees,
    altitudeMeters,
  ]);

  useFrame(({ camera }) => {
    if (flight) atmosphere.place.altitudeMeters = flight.values.altitudeMeters;

    atmosphere.update(camera);
  });

  return (
    <>
      <primitive object={atmosphere.sun} />
      <Volumes backdropNode={underAtmosphere} outputNode={withGlare}>
        <LightingContext value={lighting}>{children}</LightingContext>
      </Volumes>
    </>
  );
};

export type AtmosphereStageProps = AtmosphereProps &
  Pick<StageProps, "camera" | "target" | "fov" | "overlay"> & {
    /** What everything in it flies, and how high the scene is */
    flight?: Flight;
  };

/**
 * A live example's canvas under takram's atmosphere: the docs' usual stage,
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
    <Atmosphere {...place}>
      <Suspense fallback={null}>{children}</Suspense>
    </Atmosphere>
  );

  return (
    <ExampleCanvas camera={camera} fov={fov} overlay={overlay}>
      {flight ? (
        <FlightProvider flight={flight}>{scene}</FlightProvider>
      ) : (
        scene
      )}
      <Orbit target={target} />
    </ExampleCanvas>
  );
};
