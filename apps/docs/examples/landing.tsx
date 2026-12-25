import { type FC, useRef } from "react";
import {
  LandingControls,
  START_SETTINGS,
  VIEWS,
} from "./parts/landing-controls";
import { LandingFighter } from "./parts/landing-fighter";
import { Note, useSettings } from "./shared/controls";
import { Aim } from "./shared/orbit";
import { Stage } from "./shared/stage";

/** The docs' fighter landing, over and over, on a runway you can wet. */
const LandingExample: FC = () => {
  const [settings, change] = useSettings(START_SETTINGS);
  const line = useRef<HTMLSpanElement>(null);
  const { camera, target } = VIEWS[settings.view];

  return (
    <Stage
      camera={camera}
      target={target}
      fov={40}
      floor={null}
      reflections
      daylight
      overlay={
        <>
          <LandingControls settings={settings} change={change} />
          <Note line={line} />
        </>
      }
    >
      <Aim camera={camera} target={target} />
      <LandingFighter key={settings.view} settings={settings} line={line} />
    </Stage>
  );
};

export default LandingExample;
