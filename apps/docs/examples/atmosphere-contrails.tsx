import { type FC, useRef, useState } from "react";
import { ContrailsControls, START_SETTINGS } from "./parts/contrails-controls";
import { ContrailsFighter } from "./parts/contrails-fighter";
import { AtmosphereStage, useAtmosphereLook } from "./shared/atmosphere";
import { Note, Range, useSettings } from "./shared/controls";

/**
 * Low enough to colour the light, high enough to light the trails, and ahead
 * of the camera to its left, so the crystals scatter it forwards.
 */
const SUN_DEGREES = 20;
const SUN_AZIMUTH_DEGREES = 135;

/** The fighter and its trails, once there is light to draw them in. */
const Fighter: FC<Omit<Parameters<typeof ContrailsFighter>[0], "light">> = (
  props,
) => {
  const light = useAtmosphereLook();

  return light && <ContrailsFighter {...props} light={light} />;
};

/** The fighter's contrails under earthkit's sky, the sun and the day yours. */
const AtmosphereContrails: FC = () => {
  const [settings, change] = useSettings(START_SETTINGS);
  const [sunDegrees, setSunDegrees] = useState(SUN_DEGREES);
  const line = useRef<HTMLSpanElement>(null);

  return (
    <AtmosphereStage
      sunElevationDegrees={sunDegrees}
      sunAzimuthDegrees={SUN_AZIMUTH_DEGREES}
      // The sky is the one at the altitude the trails are flown at
      altitudeMeters={settings.altitudeMeters}
      camera={[44, 6, -76]}
      target={[0, -2, 34]}
      fov={16}
      overlay={
        <>
          <ContrailsControls settings={settings} change={change}>
            <Range
              label="sun"
              reading={`${sunDegrees}°`}
              min={-2}
              max={90}
              step={0.5}
              value={sunDegrees}
              onChange={setSunDegrees}
            />
          </ContrailsControls>
          <Note line={line} />
        </>
      }
    >
      <Fighter settings={settings} line={line} />
    </AtmosphereStage>
  );
};

export default AtmosphereContrails;
