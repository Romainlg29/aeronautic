import { degreesToRadians, radiansToDegrees } from "@aeronautic/core";
import type { CountermeasuresHandle } from "@aeronautic/countermeasures/react";
import { type FC, useMemo, useRef, useState } from "react";
import { ChaffControls, START_SETTINGS, VIEWS } from "./parts/chaff-controls";
import type { Daylight } from "./parts/chaff-daylight";
import { ChaffingFighter } from "./parts/chaffing-fighter";
import { AtmosphereStage, useAtmosphereLook } from "./shared/atmosphere";
import { LUMINANCE_SCALE } from "./shared/atmosphere-units";
import { Note, useSettings } from "./shared/controls";
import { Aim } from "./shared/orbit";

/** The fighter in the atmosphere's light, once there is light to draw it in. */
const Fighter: FC<Omit<Parameters<typeof ChaffingFighter>[0], "daylight">> = (
  props,
) => {
  const light = useAtmosphereLook();

  // One cd/m² is the atmosphere's luminance scale on screen
  const daylight = useMemo<Daylight | undefined>(() => {
    if (!light) return;

    const [red, green, blue] = light.sunColor;

    return {
      light: { ...light, exposure: LUMINANCE_SCALE },
      lux: (0.2126 * red + 0.7152 * green + 0.0722 * blue) / LUMINANCE_SCALE,
    };
  }, [light]);

  return daylight && <ChaffingFighter {...props} daylight={daylight} />;
};

/**
 * The fighter flies west, -Z, with north +X: a bearing from the nose round to
 * the left, as an azimuth from north towards east.
 */
const azimuthOf = (bearingDegrees: number) => {
  const bearing = degreesToRadians(bearingDegrees);

  return radiansToDegrees(Math.atan2(-Math.cos(bearing), -Math.sin(bearing)));
};

/** The fighter's flares and chaff under earthkit's sky, the sun yours. */
const AtmosphereCountermeasures: FC = () => {
  const [settings, change] = useSettings(START_SETTINGS);
  const [held, setHeld] = useState(false);
  const countermeasures = useRef<CountermeasuresHandle>(null);
  const line = useRef<HTMLSpanElement>(null);
  const { camera, target } = VIEWS[settings.view];

  return (
    <AtmosphereStage
      sunElevationDegrees={settings.elevationDegrees}
      sunAzimuthDegrees={azimuthOf(settings.bearingDegrees)}
      altitudeMeters={3000}
      camera={camera}
      target={target}
      fov={45}
      overlay={
        <>
          <ChaffControls
            settings={settings}
            change={change}
            hold={setHeld}
            lowestDegrees={-4}
          >
            <button
              type="button"
              onClick={() => countermeasures.current?.fire()}
            >
              Flares
            </button>
          </ChaffControls>
          <Note line={line} />
        </>
      }
    >
      <Aim camera={camera} target={target} />
      <Fighter
        countermeasures={countermeasures}
        settings={settings}
        held={held}
        line={line}
      />
    </AtmosphereStage>
  );
};

export default AtmosphereCountermeasures;
