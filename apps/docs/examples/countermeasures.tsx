import type { CountermeasuresHandle } from "@aeronautic/countermeasures/react";
import { type FC, useRef } from "react";
import {
  FlareControls,
  type FlareSettings,
  START_SETTINGS,
  VIEWS,
} from "./parts/flare-controls";
import { FlaringFighter } from "./parts/flaring-fighter";
import { Note, useSettings } from "./shared/controls";
import { Aim } from "./shared/orbit";
import { Stage } from "./shared/stage";

/**
 * The docs' fighter letting flares go at night.
 * @param props Where to start from, and whether the altitude can change
 */
const CountermeasuresExample: FC<{
  start?: Partial<FlareSettings>;
  altitude?: boolean;
}> = ({ start, altitude = false }) => {
  const [settings, change] = useSettings({ ...START_SETTINGS, ...start });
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
      overlay={
        <>
          <FlareControls
            settings={settings}
            change={change}
            fire={(payload) => countermeasures.current?.fire({ payload })}
            altitude={altitude}
          />
          <Note line={line} />
        </>
      }
    >
      <Aim camera={camera} target={target} />
      <FlaringFighter
        countermeasures={countermeasures}
        settings={settings}
        line={line}
      />
    </Stage>
  );
};

export default CountermeasuresExample;
