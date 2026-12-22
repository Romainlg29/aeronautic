import { degreesToRadians } from "@aeronautic/core";
import type { CountermeasuresHandle } from "@aeronautic/countermeasures/react";
import { type FC, useRef, useState } from "react";
import {
  ChaffControls,
  type ChaffSettings,
  START_SETTINGS,
  VIEWS,
} from "./parts/chaff-controls";
import { useClearDaylight } from "./parts/chaff-daylight";
import { ChaffingFighter } from "./parts/chaffing-fighter";
import { Note, useSettings } from "./shared/controls";
import { Aim } from "./shared/orbit";
import { Stage } from "./shared/stage";

/** The fighter, its chaff, and the sun and the sky both are lit by. */
const SunlitFighter: FC<
  Omit<Parameters<typeof ChaffingFighter>[0], "daylight">
> = (props) => {
  const { elevationDegrees, bearingDegrees }: ChaffSettings = props.settings;
  const daylight = useClearDaylight(
    degreesToRadians(elevationDegrees),
    degreesToRadians(bearingDegrees),
  );
  const { sunDirection, sunIntensity } = daylight.light;

  return (
    <>
      <ChaffingFighter {...props} daylight={daylight} />
      <hemisphereLight args={["#8cacdc", "#5a5a50", daylight.skyIntensity]} />
      <directionalLight position={sunDirection} intensity={sunIntensity} />
    </>
  );
};

/** The docs' fighter letting chaff go in the sun. */
const ChaffInTheSunExample: FC = () => {
  const [settings, change] = useSettings(START_SETTINGS);
  const [held, setHeld] = useState(false);
  const countermeasures = useRef<CountermeasuresHandle>(null);
  const line = useRef<HTMLSpanElement>(null);
  const { camera, target } = VIEWS[settings.view];

  return (
    <Stage
      camera={camera}
      target={target}
      fov={45}
      floor={null}
      sky={false}
      daylight
      overlay={
        <>
          <ChaffControls settings={settings} change={change} hold={setHeld} />
          <Note line={line} />
        </>
      }
    >
      <Aim camera={camera} target={target} />
      <SunlitFighter
        countermeasures={countermeasures}
        settings={settings}
        held={held}
        line={line}
      />
    </Stage>
  );
};

export default ChaffInTheSunExample;
