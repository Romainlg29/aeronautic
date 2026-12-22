import { useInstance, useVolumePass } from "@aeronautic/core/react";
import { useFrame, useThree } from "@react-three/fiber";
import { type FC, useEffect, useRef } from "react";
import type {
  DirectionalLight,
  GridHelper,
  HemisphereLight,
  LineBasicMaterial,
  Vector3Tuple,
} from "three";
import { DAY, NIGHT, type SkyPalette } from "./skies";
import { SkyLight } from "./sky-light";

const SUN_POSITION: Vector3Tuple = [-5, 10, 5];

type SkyProps = {
  /** Whether it is day. A change fades, and rebuilds nothing */
  day: boolean;

  /** How high the grid is, in metres. None by default */
  floorMeters?: number | null;

  /** Whether it lights the scene and the effects, or leaves both to it */
  lamps?: boolean;

  sunPosition?: Vector3Tuple;
  nightPalette?: SkyPalette;
  dayPalette?: SkyPalette;
};

/**
 * A night or a daylit sky: the background, the lamps, the grid, every plume's
 * exposure and the light on every vapour under it.
 */
export const Sky: FC<SkyProps> = ({
  day,
  floorMeters = null,
  lamps = true,
  sunPosition = SUN_POSITION,
  nightPalette = NIGHT,
  dayPalette = DAY,
}) => {
  const scene = useThree((state) => state.scene);
  const volumes = useVolumePass();
  const hemisphere = useRef<HemisphereLight>(null);
  const sun = useRef<DirectionalLight>(null);
  const grid = useRef<GridHelper>(null);
  const light = useInstance(
    () => new SkyLight(nightPalette, dayPalette, day ? 1 : 0),
    [nightPalette, dayPalette],
  );

  useEffect(() => {
    const previous = scene.background;

    scene.background = light.background;

    return () => {
      scene.background = previous;
    };
  }, [scene, light]);

  useFrame((_state, deltaSeconds) => {
    light.fade(day, deltaSeconds);
    scene.environmentIntensity = light.strength("reflections");

    if (grid.current) {
      (grid.current.material as LineBasicMaterial).color.copy(light.grid);
    }

    if (!hemisphere.current || !sun.current) return;

    hemisphere.current.intensity = light.strength("hemisphereIntensity");
    sun.current.intensity = light.strength("sunIntensity");
    sun.current.color.copy(light.sunColor);

    // Every frame, so an effect that arrives late comes under the sky too
    scene.traverse(light.illuminate);
    volumes?.scene.traverse(light.illuminate);
  });

  return (
    <>
      {lamps && (
        <>
          <hemisphereLight ref={hemisphere} args={["#8090b0", "#101010"]} />
          <directionalLight ref={sun} position={sunPosition} />
        </>
      )}
      {floorMeters !== null && (
        // White, so the material's colour is the line's, and can fade
        <gridHelper
          ref={grid}
          args={[200, 100, "#ffffff", "#ffffff"]}
          position={[0, floorMeters, 0]}
        />
      )}
    </>
  );
};
